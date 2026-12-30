package inventory;

import static org.assertj.core.api.Assertions.assertThat;

import inventory.Issue.Code;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;

class DeviceRulesTest {

    private static final Instant NOW = Instant.parse("2026-12-29T12:00:00Z");
    private static final LocalDate TODAY = LocalDate.parse("2026-12-29");
    private final DeviceRules rules = new DeviceRules(Clock.fixed(NOW, ZoneOffset.UTC));

    private static Device device(String edition, LocalDate proEnd, LocalDate enterpriseEnd, int free,
                                 LocalDate firmware, Instant seen, Integer failed) {
        return new Device(1, "S1", "PC-1", "Example", "Laptop", "CPU", 16, 500, free, firmware, "Windows 11", edition,
                26200, seen, "Windows 11 25H2", proEnd, enterpriseEnd, 1L, NOW, 12, failed, 0);
    }

    private static Device supported(LocalDate end) {
        return device("Professional", end, end.plusYears(1), 200, TODAY.minusYears(1), NOW, 0);
    }

    private List<Code> codes(Device d) {
        return rules.check(d).stream().map(Issue::code).toList();
    }

    @Test
    void healthyDeviceHasNoIssues() {
        assertThat(codes(supported(TODAY.plusYears(1)))).isEmpty();
    }

    @Test
    void lastDayOfSupportStillCountsAsSupported() {
        assertThat(codes(supported(TODAY))).containsExactly(Code.WINDOWS_ENDING_SOON);
        assertThat(codes(supported(TODAY.minusDays(1)))).containsExactly(Code.WINDOWS_UNSUPPORTED);
    }

    @Test
    void warningStartsExactly180DaysBefore() {
        assertThat(codes(supported(TODAY.plusDays(180)))).containsExactly(Code.WINDOWS_ENDING_SOON);
        assertThat(codes(supported(TODAY.plusDays(181)))).isEmpty();
    }

    @Test
    void enterpriseUsesItsOwnLongerDate() {
        LocalDate past = TODAY.minusDays(30);
        LocalDate later = TODAY.plusYears(1);
        assertThat(codes(device("Professional", past, later, 200, null, NOW, 0)))
                .containsExactly(Code.WINDOWS_UNSUPPORTED);
        assertThat(codes(device("Enterprise", past, later, 200, null, NOW, 0))).isEmpty();
    }

    @Test
    void unknownBuildIsReportedNotAssumedFine() {
        assertThat(codes(device("Professional", null, null, 200, null, NOW, 0)))
                .containsExactly(Code.WINDOWS_UNKNOWN);
    }

    @Test
    void diskLimitIsBelowTenPercent() {
        LocalDate end = TODAY.plusYears(1);
        assertThat(codes(device("Professional", end, end, 50, null, NOW, 0))).isEmpty();
        assertThat(codes(device("Professional", end, end, 49, null, NOW, 0))).containsExactly(Code.LOW_DISK);
    }

    @Test
    void neverCheckedAndUnreadableAreBothIncomplete() {
        LocalDate end = TODAY.plusYears(1);
        Device never = new Device(1, "S1", "PC-1", "Example", "Laptop", "CPU", 16, 500, 200, null, "Windows 11",
                "Professional", 26200, NOW, "Windows 11 25H2", end, end, null, null, null, null, null);
        Device unreadable = new Device(1, "S1", "PC-1", "Example", "Laptop", "CPU", 16, 500, 200, null, "Windows 11",
                "Professional", 26200, NOW, "Windows 11 25H2", end, end, 1L, NOW, 11, 0, 1);
        assertThat(codes(never)).containsExactly(Code.BASELINE_INCOMPLETE);
        assertThat(codes(unreadable)).containsExactly(Code.BASELINE_INCOMPLETE);
    }

    @Test
    void silentOldAndFailingDeviceShowsEveryReason() {
        LocalDate end = TODAY.plusYears(1);
        Instant longAgo = NOW.minusSeconds(31L * 24 * 3600);
        assertThat(codes(device("Professional", end, end, 200, TODAY.minusYears(4), longAgo, 2)))
                .containsExactly(Code.BASELINE_FAILED, Code.NOT_SEEN, Code.OLD_FIRMWARE);
    }
}
