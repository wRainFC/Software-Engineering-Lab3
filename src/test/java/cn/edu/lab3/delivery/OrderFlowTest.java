package cn.edu.lab3.delivery;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class OrderFlowTest {
  private final Db db = mock(Db.class);
  private final Audit audit = mock(Audit.class);
  private final Actor customer = new Actor(7, "customer", "CUSTOMER");
  private final Actor merchant = new Actor(8, "merchant", "MERCHANT");
  private final Actor admin = new Actor(1, "admin", "ADMIN");
  private final Actor rider = new Actor(9, "rider", "RIDER");
  private final Actor system = new Actor(0, "系统时钟", "SYSTEM");
  private final OrderFlow.Command accept =
      new OrderFlow.Command("ACCEPT", 0, "test", "", null, null);

  private OrderFlow flowAt(long millis, String status, boolean consumed) {
    Map<String, Object> order = new HashMap<>();
    order.put("id", 1L);
    order.put("customer_id", 7L);
    order.put("shop_id", 2L);
    order.put("status", status);
    order.put("deadline", 300000L);
    order.put("version", 0L);
    order.put("consumed", consumed);
    order.put("reason", "旧备注");
    order.put("total", 2500L);
    when(db.one("SELECT * FROM orders WHERE id=? FOR UPDATE", 1L)).thenReturn(order);
    when(db.number("SELECT owner_id FROM shop WHERE id=?", 2L)).thenReturn(8L);
    when(db.rows(contains("FROM action_receipt"), any(Object[].class))).thenReturn(List.of());
    when(db.rows("SELECT * FROM order_item WHERE order_id=? ORDER BY dish_id", 1L))
        .thenReturn(List.of(Map.of("dish_id", 10L, "quantity", 2L)));
    when(db.update(anyString(), any(Object[].class))).thenReturn(1);
    return new OrderFlow(db, audit,
        Clock.fixed(Instant.ofEpochMilli(millis), ZoneOffset.UTC));
  }

  private OrderFlow flowAt(long millis, String status) {
    return flowAt(millis, status, false);
  }

  @Test
  void lastMillisecondBeforeDeadlineAllowsAcceptance() {
    assertEquals(new OrderFlow.Result("ACCEPTED", 1),
        flowAt(299999, "WAITING").apply(merchant, 1, accept));
  }

  @Test
  void deadlineBelongsToTimeoutEvenBeforeSchedulerRuns() {
    var flow = flowAt(300000, "WAITING");
    Problem p = assertThrows(Problem.class, () -> flow.apply(merchant, 1, accept));
    assertEquals(409, p.status);
  }

  @Test
  void timeoutBeforeDeadlineIsRejected() {
    var flow = flowAt(299999, "WAITING");
    var cmd = new OrderFlow.Command("TIMEOUT", 0, "t-1", "", null, null);
    assertEquals(409, assertThrows(Problem.class, () -> flow.apply(system, 1, cmd)).status);
  }

  @Test
  void timeoutAtDeadlineCancelsOrderAndRestoresStockWithoutReceipt() {
    var flow = flowAt(300000, "WAITING");
    var cmd = new OrderFlow.Command("TIMEOUT", 0, "t-2", "", null, null);
    assertEquals(new OrderFlow.Result("CANCELLED", 1), flow.apply(system, 1, cmd));
    verify(db).update(contains("INSERT INTO refund"), any(Object[].class));
    verify(db, never()).update(contains("INSERT INTO action_receipt"), any(Object[].class));
  }

  @Test
  void terminalOrderRejectsAcceptance() {
    var flow = flowAt(10000, "CANCELLED");
    assertEquals(409, assertThrows(Problem.class, () -> flow.apply(merchant, 1, accept)).status);
  }

  @Test
  void wrongRoleCannotAccept() {
    var flow = flowAt(10000, "WAITING");
    assertEquals(403, assertThrows(Problem.class, () -> flow.apply(customer, 1, accept)).status);
  }

  @Test
  void unknownAndNullActionThrowBadRequest() {
    var flow = flowAt(10000, "WAITING");
    var bad = new OrderFlow.Command("FLY", 0, "r1", "", null, null);
    var nil = new OrderFlow.Command(null, 0, "r2", "", null, null);
    assertEquals(400, assertThrows(Problem.class, () -> flow.apply(merchant, 1, bad)).status);
    assertEquals(400, assertThrows(Problem.class, () -> flow.apply(merchant, 1, nil)).status);
  }

  @Test
  void versionMismatchThrowsConflict() {
    var flow = flowAt(10000, "WAITING");
    var stale = new OrderFlow.Command("ACCEPT", 5, "r3", "", null, null);
    assertEquals(409, assertThrows(Problem.class, () -> flow.apply(merchant, 1, stale)).status);
  }

  @Test
  void reasonOver240CharsIsRejected() {
    var flow = flowAt(10000, "WAITING");
    var tooLong = new OrderFlow.Command("CANCEL", 0, "r4", "a".repeat(241), null, null);
    assertEquals(400, assertThrows(Problem.class, () -> flow.apply(customer, 1, tooLong)).status);
  }

  @Test
  void idempotentReplayReturnsCachedResultAndConflictOnDifferentPayload() {
    var flow = flowAt(10000, "WAITING");
    String digest = Checkout.digest("1/" + accept);
    when(db.rows("SELECT * FROM action_receipt WHERE operator_id=? AND request_no=?", 8L, "test"))
        .thenReturn(List.of(Map.of(
            "digest", digest, "result_status", "ACCEPTED", "result_version", 1L)));
    assertEquals(new OrderFlow.Result("ACCEPTED", 1), flow.apply(merchant, 1, accept));

    var altered = new OrderFlow.Command("ACCEPT", 1, "test", "changed", null, null);
    assertEquals(409, assertThrows(Problem.class, () -> flow.apply(merchant, 1, altered)).status);
  }

  @Test
  void unauthorizedCustomerAndMerchantAreDenied() {
    var flow = flowAt(10000, "WAITING");
    var otherCustomer = new Actor(99, "stranger", "CUSTOMER");
    var otherMerchant = new Actor(88, "otherShop", "MERCHANT");
    var cancel = new OrderFlow.Command("CANCEL", 0, "c1", "", null, null);
    assertEquals(403, assertThrows(Problem.class,
        () -> flow.apply(otherCustomer, 1, cancel)).status);
    assertEquals(403, assertThrows(Problem.class,
        () -> flow.apply(otherMerchant, 1, accept)).status);
  }

  @Test
  void rejectRequiresNonBlankReasonAndCancelsOrder() {
    var flow = flowAt(10000, "WAITING");
    var blank = new OrderFlow.Command("REJECT", 0, "rej1", "   ", null, null);
    assertEquals(400, assertThrows(Problem.class, () -> flow.apply(merchant, 1, blank)).status);

    var valid = new OrderFlow.Command("REJECT", 0, "rej2", "原料售罄", null, null);
    assertEquals(new OrderFlow.Result("CANCELLED", 1), flow.apply(merchant, 1, valid));
  }

  @Test
  void requestCancelApproveAndDeclineTransitions() {
    var flow = flowAt(10000, "ACCEPTED");
    var req = new OrderFlow.Command("REQUEST_CANCEL", 0, "rc1", "不想吃了", null, null);
    assertEquals(new OrderFlow.Result("ACCEPTED", 1), flow.apply(customer, 1, req));

    var declineBlank = new OrderFlow.Command("DECLINE", 0, "dec1", "", null, null);
    assertEquals(400, assertThrows(Problem.class,
        () -> flow.apply(merchant, 1, declineBlank)).status);

    var decline = new OrderFlow.Command("DECLINE", 0, "dec2", "已在备料", null, null);
    assertEquals(new OrderFlow.Result("ACCEPTED", 1), flow.apply(merchant, 1, decline));

    var approve = new OrderFlow.Command("APPROVE", 0, "app1", "", null, null);
    assertEquals(new OrderFlow.Result("CANCELLED", 1), flow.apply(merchant, 1, approve));
  }

  @Test
  void cookExpiresPendingCancelAndConsumesHeldStock() {
    var flow = flowAt(10000, "ACCEPTED");
    var cook = new OrderFlow.Command("COOK", 0, "ck1", "", null, null);
    assertEquals(new OrderFlow.Result("COOKING", 1), flow.apply(merchant, 1, cook));
    verify(db).update("UPDATE cancel_request SET status='EXPIRED' WHERE pending_order=?", 1L);
    verify(db).update(contains("UPDATE dish SET held=held-?"), eq(2L), eq(0L), eq(10L), eq(2L));
  }

  @Test
  void abortAfterConsumedDoesNotRestoreStock() {
    var flow = flowAt(10000, "COOKING", true);
    var abort = new OrderFlow.Command("ABORT", 0, "ab1", "厨房设备故障", null, null);
    assertEquals(new OrderFlow.Result("CANCELLED", 1), flow.apply(admin, 1, abort));
    verify(db, never()).update(contains("UPDATE dish SET held=held-?"), any(Object[].class));
    verify(db).update(contains("INSERT INTO refund"), any(Object[].class));
  }

  @Test
  void readyAndAssignRiderValidation() {
    var cookingFlow = flowAt(10000, "COOKING");
    assertEquals(new OrderFlow.Result("READY", 1),
        cookingFlow.apply(merchant, 1, new OrderFlow.Command("READY", 0, "rd1", "", null, null)));

    var readyFlow = flowAt(10000, "READY");
    var nullRider = new OrderFlow.Command("ASSIGN", 0, "as1", "", null, null);
    assertEquals(400, assertThrows(Problem.class, () -> readyFlow.apply(admin, 1, nullRider))
        .status);

    when(db.one("SELECT role,enabled FROM users WHERE id=? FOR UPDATE", 99L))
        .thenReturn(Map.of("role", "RIDER", "enabled", false));
    var disabledRider = new OrderFlow.Command("ASSIGN", 0, "as2", "", 99L, null);
    assertEquals(400, assertThrows(Problem.class, () -> readyFlow.apply(admin, 1, disabledRider))
        .status);

    when(db.one("SELECT role,enabled FROM users WHERE id=? FOR UPDATE", 9L))
        .thenReturn(Map.of("role", "RIDER", "enabled", true));
    var okAssign = new OrderFlow.Command("ASSIGN", 0, "as3", "", 9L, null);
    assertEquals(new OrderFlow.Result("READY", 1), readyFlow.apply(admin, 1, okAssign));
  }

  @Test
  void riderPickDeliverExceptionAndAdminRestoreFlow() {
    when(db.number(contains("FROM delivery_task"), eq(55L), eq(1L), eq(9L))).thenReturn(1L);

    var readyFlow = flowAt(10000, "READY");
    var noTask = new OrderFlow.Command("PICK", 0, "pk0", "", null, null);
    assertEquals(403, assertThrows(Problem.class, () -> readyFlow.apply(rider, 1, noTask)).status);

    var pick = new OrderFlow.Command("PICK", 0, "pk1", "", null, 55L);
    assertEquals(new OrderFlow.Result("DELIVERING", 1), readyFlow.apply(rider, 1, pick));

    var deliveringFlow = flowAt(10000, "DELIVERING");
    var exBlank = new OrderFlow.Command("EXCEPTION", 0, "ex0", "", null, 55L);
    assertEquals(400, assertThrows(Problem.class, () -> deliveringFlow.apply(rider, 1, exBlank))
        .status);

    var exOk = new OrderFlow.Command("EXCEPTION", 0, "ex1", "联系不上顾客", null, 55L);
    assertEquals(new OrderFlow.Result("EXCEPTION", 1), deliveringFlow.apply(rider, 1, exOk));

    var deliver = new OrderFlow.Command("DELIVER", 0, "dl1", "", null, 55L);
    assertEquals(new OrderFlow.Result("DELIVERED", 1), deliveringFlow.apply(rider, 1, deliver));

    var exceptionFlow = flowAt(10000, "EXCEPTION");
    var restore = new OrderFlow.Command("RESTORE", 0, "rs1", "", null, null);
    assertEquals(new OrderFlow.Result("READY", 1), exceptionFlow.apply(admin, 1, restore));
  }

  @Test
  void customerConfirmAndAdminRetryRefund() {
    var deliveredFlow = flowAt(10000, "DELIVERED");
    var confirm = new OrderFlow.Command("CONFIRM", 0, "cf1", "", null, null);
    assertEquals(new OrderFlow.Result("COMPLETED", 1), deliveredFlow.apply(customer, 1, confirm));

    var cancelledFlow = flowAt(10000, "CANCELLED");
    var retry = new OrderFlow.Command("RETRY_REFUND", 0, "rr1", "", null, null);
    assertEquals(new OrderFlow.Result("CANCELLED", 1), cancelledFlow.apply(admin, 1, retry));
    verify(db).update(contains("UPDATE refund SET status='PROCESSING'"), any(Object[].class));
  }
}
