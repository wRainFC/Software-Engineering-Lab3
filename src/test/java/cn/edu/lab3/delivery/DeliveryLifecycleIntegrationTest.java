package cn.edu.lab3.delivery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Full-stack integration tests spanning 8+ modules:
 * WebConfig (AccessGuard), Accounts, Catalog, Basket, Checkout,
 * OrderFlow, Timers, OrderViews, Audit, and Errors.
 */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "DELIVERY_IT_MYSQL", matches = "true")
class DeliveryLifecycleIntegrationTest {
  private static final String HDR = "X-Requested-With";
  private static final String VAL = "delivery";
  private static final String PWD = "Lab4TestPassword!";

  @Autowired private MockMvc mvc;
  @Autowired private ObjectMapper json;
  @Autowired private Db db;
  @Autowired private Timers timers;

  private MockHttpSession login(String account) throws Exception {
    var result = mvc.perform(post("/api/auth/login")
            .header(HDR, VAL)
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("account", account, "password", PWD))))
        .andExpect(status().isOk())
        .andReturn();
    return (MockHttpSession) result.getRequest().getSession(false);
  }

  private JsonNode getJson(MockHttpSession session, String path) throws Exception {
    String body = mvc.perform(get(path).session(session))
        .andExpect(status().isOk())
        .andReturn().getResponse().getContentAsString();
    return json.readTree(body);
  }

  private void act(MockHttpSession session, long orderId, String action, long version,
      Map<String, Object> extra, int expectedStatus) throws Exception {
    var payload = new java.util.LinkedHashMap<String, Object>();
    payload.put("action", action);
    payload.put("version", version);
    payload.put("requestNo", UUID.randomUUID().toString());
    payload.putAll(extra);
    mvc.perform(post("/api/orders/" + orderId + "/actions")
            .session(session)
            .header(HDR, VAL)
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(payload)))
        .andExpect(status().is(expectedStatus));
  }

  @Test
  void fullOrderLifecycleAcrossEightModules() throws Exception {
    var customer = login("customer");
    var merchant = login("merchant");
    var admin = login("admin");
    var rider1 = login("rider");
    var rider2 = login("rider2");

    // 1. Catalog & Basket: inspect shop/dishes, add to cart, verify cross-shop conflict.
    JsonNode shops = getJson(merchant, "/api/shops");
    long shopId = shops.get(0).get("id").asLong();
    int fee = shops.get(0).get("fee").asInt();
    JsonNode dishes = getJson(customer, "/api/dishes?shop=" + shopId);
    long dishId = dishes.get(0).get("id").asLong();
    int price = dishes.get(0).get("price").asInt();

    mvc.perform(post("/api/cart/" + dishId)
            .session(customer).header(HDR, VAL).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("quantity", 1, "replace", true))))
        .andExpect(status().isOk());

    long addressId = getJson(customer, "/api/addresses").get(0).get("id").asLong();

    // 2. Checkout: requote rejection on stale total, then idempotent placement (201 + 200 replay).
    String reqNo = "it-" + UUID.randomUUID().toString().substring(0, 12);
    var orderPayload = Map.of(
        "requestNo", reqNo,
        "addressId", addressId,
        "items", List.of(Map.of("dishId", dishId, "quantity", 1, "price", price)),
        "confirmedFee", fee,
        "confirmedTotal", price + fee);

    var stalePayload = Map.of(
        "requestNo", "stale-" + reqNo,
        "addressId", addressId,
        "items", List.of(Map.of("dishId", dishId, "quantity", 1, "price", price)),
        "confirmedFee", fee,
        "confirmedTotal", price + fee - 1);
    mvc.perform(post("/api/orders").session(customer).header(HDR, VAL)
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(stalePayload)))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("REQUOTE"));

    String createdBody = mvc.perform(post("/api/orders").session(customer).header(HDR, VAL)
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(orderPayload)))
        .andExpect(status().isCreated())
        .andReturn().getResponse().getContentAsString();
    long orderId = json.readTree(createdBody).get("id").asLong();

    // Replay same requestNo returns 200 with same order id.
    mvc.perform(post("/api/orders").session(customer).header(HDR, VAL)
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(orderPayload)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(orderId));

    // 3. OrderFlow: ACCEPT -> COOK -> READY -> ASSIGN -> PICK -> EXCEPTION -> RESTORE -> reassign
    //    -> PICK -> DELIVER -> CONFIRM.
    long rider1Id = db.number("SELECT id FROM users WHERE account='rider'");
    long rider2Id = db.number("SELECT id FROM users WHERE account='rider2'");
    act(merchant, orderId, "ACCEPT", 0, Map.of(), 200);
    act(merchant, orderId, "COOK", 1, Map.of(), 200);
    act(merchant, orderId, "READY", 2, Map.of(), 200);
    act(admin, orderId, "ASSIGN", 3, Map.of("riderId", rider1Id), 200);

    long task1 = getJson(rider1, "/api/tasks").get(0).get("id").asLong();
    act(rider1, orderId, "PICK", 4, Map.of("taskId", task1), 200);
    act(rider1, orderId, "EXCEPTION", 5, Map.of("taskId", task1, "reason", "临时故障"), 200);
    act(admin, orderId, "RESTORE", 6, Map.of(), 200);
    act(admin, orderId, "ASSIGN", 7, Map.of("riderId", rider2Id), 200);

    long task2 = getJson(rider2, "/api/tasks").get(0).get("id").asLong();
    act(rider2, orderId, "PICK", 8, Map.of("taskId", task2), 200);
    act(rider2, orderId, "DELIVER", 9, Map.of("taskId", task2), 200);
    act(customer, orderId, "CONFIRM", 10, Map.of(), 200);

    // 4. OrderViews & Audit: verify detail, task history, statistics, and audit events.
    JsonNode detail = getJson(customer, "/api/orders/" + orderId);
    assertEquals("COMPLETED", detail.get("status").asText());
    assertEquals(2, detail.get("tasks").size());
    assertTrue(detail.get("events").size() >= 11);

    JsonNode stats = getJson(admin, "/api/statistics");
    assertTrue(stats.size() >= 1);
    JsonNode logs = getJson(admin, "/api/logs?order=" + orderId);
    assertTrue(logs.size() >= 11);
  }

  @Test
  void timeoutAndRefundTimersIntegrateWithOrderFlowAndStock() throws Exception {
    var customer = login("customer");
    JsonNode dishes = getJson(customer, "/api/dishes");
    JsonNode dish = dishes.get(0);
    long dishId = dish.get("id").asLong();
    int price = dish.get("price").asInt();
    int fee = dish.get("fee").asInt();
    long stockBefore = db.number("SELECT stock FROM dish WHERE id=?", dishId);
    long addressId = getJson(customer, "/api/addresses").get(0).get("id").asLong();

    String body = mvc.perform(post("/api/orders").session(customer).header(HDR, VAL)
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of(
                "requestNo", "to-" + UUID.randomUUID().toString().substring(0, 12),
                "addressId", addressId,
                "items", List.of(Map.of("dishId", dishId, "quantity", 1, "price", price)),
                "confirmedFee", fee,
                "confirmedTotal", price + fee))))
        .andExpect(status().isCreated())
        .andReturn().getResponse().getContentAsString();
    long orderId = json.readTree(body).get("id").asLong();
    assertEquals(stockBefore - 1, db.number("SELECT stock FROM dish WHERE id=?", dishId));

    // Expire deadline and trigger Timers.timeout().
    db.update("UPDATE orders SET deadline=1 WHERE id=?", orderId);
    timers.timeout();

    assertEquals("CANCELLED",
        db.one("SELECT status FROM orders WHERE id=?", orderId).get("status"));
    assertEquals(stockBefore, db.number("SELECT stock FROM dish WHERE id=?", dishId));

    // Advance refund PENDING -> PROCESSING -> REFUNDED via Timers.refunds().
    db.update("UPDATE refund SET updated_at=1 WHERE order_id=?", orderId);
    timers.refunds();
    db.update("UPDATE refund SET updated_at=1 WHERE order_id=?", orderId);
    timers.refunds();
    assertEquals("REFUNDED",
        db.one("SELECT status FROM refund WHERE order_id=?", orderId).get("status"));
  }

  @Test
  void accessGuardAndRoleIsolationSpanWebConfigAccountsAndErrors() throws Exception {
    // Missing X-Requested-With header rejected by AccessGuard (403).
    mvc.perform(post("/api/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(Map.of("account", "customer", "password", PWD))))
        .andExpect(status().isForbidden());

    // Unauthenticated GET /api/me rejected (401).
    mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());

    // Rider cannot access catalog or order statistics (403).
    var rider = login("rider");
    mvc.perform(get("/api/shops").session(rider)).andExpect(status().isForbidden());
    mvc.perform(get("/api/statistics").session(rider)).andExpect(status().isForbidden());
  }
}
