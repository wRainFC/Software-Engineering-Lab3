package cn.edu.lab3.delivery;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

class ProblemAndFiltersTest {

  @Test
  void problemFieldTrimsAndEnforcesBounds() {
    assertEquals("老街牛肉面", Problem.field("  老街牛肉面  ", 10, "店名"));
    assertEquals("a".repeat(10), Problem.field("a".repeat(10), 10, "店名"));
    assertEquals(400, assertThrows(Problem.class, () -> Problem.field(null, 10, "店名")).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.field("   ", 10, "店名")).status);
    assertEquals(400, assertThrows(Problem.class,
        () -> Problem.field("a".repeat(11), 10, "店名")).status);
  }

  @Test
  void problemPhoneValidatesMainlandMobile() {
    assertEquals("13800000001", Problem.phone("13800000001"));
    assertEquals("19912345678", Problem.phone("19912345678"));
    assertEquals(400, assertThrows(Problem.class, () -> Problem.phone(null)).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.phone("12800000001")).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.phone("1380000000")).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.phone("138000000012")).status);
  }

  @Test
  void problemRequestNoAcceptsValidAsciiAndRejectsInvalid() {
    assertEquals("req_01-AZ", Problem.requestNo("req_01-AZ"));
    assertEquals("a".repeat(64), Problem.requestNo("a".repeat(64)));
    assertEquals(400, assertThrows(Problem.class, () -> Problem.requestNo(null)).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.requestNo("")).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.requestNo("a".repeat(65))).status);
    assertEquals(400, assertThrows(Problem.class, () -> Problem.requestNo("req 1")).status);
  }

  @Test
  void problemFactoriesReturnExpectedStatusCodes() {
    assertEquals(404, Problem.missing().status);
    assertEquals(403, Problem.denied().status);
    assertEquals(409, Problem.conflict("冲突").status);
  }

  @Test
  void filtersNumericHandlesBoundaryValues() {
    assertNull(Filters.numeric(null));
    assertNull(Filters.numeric("   "));
    assertEquals(0L, Filters.numeric("0"));
    assertEquals(Long.MAX_VALUE, Filters.numeric(String.valueOf(Long.MAX_VALUE)));
    assertEquals(400, assertThrows(Problem.class, () -> Filters.numeric("-1")).status);
    assertEquals(400, assertThrows(Problem.class, () -> Filters.numeric("abc")).status);
  }

  @Test
  void filtersWhereAndRangeBuildParameterizedPredicates() {
    var empty = new Filters();
    assertEquals("", empty.where());
    assertEquals(0, empty.args().length);

    var f = new Filters();
    f.optional(Map.of("status", "WAITING", "blank", "  "), "status", "o.status");
    f.optional(Map.of("blank", "  "), "blank", "o.other");
    f.range(Map.of("from", "100", "until", "200"), "from", "until", "o.created_at", true);
    f.range(Map.of("min", "50", "max", "50"), "min", "max", "o.total", false);

    assertEquals(" WHERE o.status = ? AND o.created_at >= ? AND o.created_at < ? "
        + "AND o.total >= ? AND o.total <= ?", f.where());
    assertArrayEquals(new Object[]{"WAITING", 100L, 200L, 50L, 50L}, f.args());
  }

  @Test
  void filtersRangeRejectsInvertedInterval() {
    var f = new Filters();
    assertEquals(400, assertThrows(Problem.class,
        () -> f.range(Map.of("min", "300", "max", "100"), "min", "max", "o.total", false)).status);
  }

  @Test
  void catalogCoversMatchesMultipleSeparatorsAndTrimsSpaces() {
    assertTrue(Catalog.covers("仙林校区, 仙林街道、鼓楼校区，新街口", "仙林街道"));
    assertTrue(Catalog.covers("仙林校区,仙林街道", "仙林校区"));
    assertFalse(Catalog.covers("仙林校区,仙林街道", "江宁校区"));
  }

  @Test
  void catalogChangedThrowsConflictWhenNotOne() {
    Catalog.changed(1);
    assertEquals(409, assertThrows(Problem.class, () -> Catalog.changed(0)).status);
    assertEquals(409, assertThrows(Problem.class, () -> Catalog.changed(2)).status);
  }

  @Test
  void regressionFixesCoverNullSafetyBoundsAndHalfOpenRange() {
    // Fix #1: Accounts.logout handles absent session without NPE.
    var accounts = new Accounts(mock(Db.class), new BCryptPasswordEncoder(), mock(Audit.class));
    assertDoesNotThrow(() -> accounts.logout(new MockHttpServletRequest()));

    // Fix #2: Catalog.covers handles null inputs and surrounding whitespace safely.
    assertFalse(Catalog.covers(null, "仙林校区"));
    assertFalse(Catalog.covers("仙林校区", null));
    assertTrue(Catalog.covers("仙林校区,仙林街道", "  仙林校区  "));

    // Fix #3: Db.num & Db.number convert missing/null values into 404 Problem instead of NPE.
    Map<String, Object> row = new HashMap<>();
    row.put("k", null);
    assertEquals(404, assertThrows(Problem.class, () -> Db.num(row, "k")).status);
    assertEquals(404, assertThrows(Problem.class, () -> Db.num(null, "k")).status);
    JdbcTemplate jdbc = mock(JdbcTemplate.class);
    when(jdbc.queryForObject("SELECT SUM(total) FROM orders", Long.class)).thenReturn(null);
    assertEquals(404, assertThrows(Problem.class,
        () -> new Db(jdbc).number("SELECT SUM(total) FROM orders")).status);

    // Fix #4: Filters.range with openEnd=true rejects contradictory empty interval [7, 7).
    var f = new Filters();
    assertEquals(400, assertThrows(Problem.class,
        () -> f.range(Map.of("from", "7", "until", "7"), "from", "until", "o.created_at", true))
        .status);

    // Fix #5: Catalog.saveShop rejects delivery fee exceeding 99999 cents.
    var catalog = new Catalog(mock(Db.class), mock(Audit.class));
    var merchant = new Actor(8, "merchant", "MERCHANT");
    var excessiveFee = new Catalog.ShopInput("测试店", "13800000001", "仙林校区", 100000, "OPEN", 0);
    assertEquals(400, assertThrows(Problem.class,
        () -> catalog.saveShop(merchant, null, excessiveFee)).status);
  }
}
