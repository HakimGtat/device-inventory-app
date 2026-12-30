package inventory;

import inventory.Issue.Code;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Component;

/** Decides which computers need attention. It only looks at data: no database, no web. */
@Component
public class DeviceRules {

    // These limits are this project's choices, not a federal rule.
    static final int SUPPORT_WARNING_DAYS = 180;
    static final int LOW_DISK_PERCENT = 10;
    static final int NOT_SEEN_DAYS = 30;
    static final int OLD_FIRMWARE_YEARS = 3;

    private final Clock clock;

    public DeviceRules(Clock clock) {
        this.clock = clock;
    }

    public List<Issue> check(Device device) {
        LocalDate today = LocalDate.now(clock);
        List<Issue> issues = new ArrayList<>();

        LocalDate end = device.supportEnds();
        if (end == null) {
            issues.add(new Issue(Code.WINDOWS_UNKNOWN,
                    "Windows build " + device.windowsBuild() + " is not in the support table"));
        } else if (today.isAfter(end)) {
            issues.add(new Issue(Code.WINDOWS_UNSUPPORTED, "Windows updates ended on " + end));
        } else if (!today.plusDays(SUPPORT_WARNING_DAYS).isBefore(end)) {
            issues.add(new Issue(Code.WINDOWS_ENDING_SOON, "Windows updates end on " + end));
        }

        if (device.baselineReportId() != null && device.checksFailed() > 0) {
            int failed = device.checksFailed();
            issues.add(new Issue(Code.BASELINE_FAILED,
                    failed + (failed == 1 ? " security check failed" : " security checks failed")));
        }

        // A gap in what we know is shown as a gap, never as a pass.
        if (device.baselineReportId() == null) {
            issues.add(new Issue(Code.BASELINE_INCOMPLETE, "Security was never checked"));
        } else if (device.checksUnknown() > 0) {
            int unknown = device.checksUnknown();
            issues.add(new Issue(Code.BASELINE_INCOMPLETE,
                    unknown + (unknown == 1 ? " security check" : " security checks") + " could not be read"));
        }

        // Multiply as long so a very large disk cannot overflow an int.
        if (device.diskFreeGb() * 100L < (long) device.diskTotalGb() * LOW_DISK_PERCENT) {
            issues.add(new Issue(Code.LOW_DISK,
                    "Only " + device.diskFreeGb() + " GB free of " + device.diskTotalGb() + " GB"));
        }

        long daysSilent = ChronoUnit.DAYS.between(device.lastSeen(), Instant.now(clock));
        if (daysSilent > NOT_SEEN_DAYS) {
            issues.add(new Issue(Code.NOT_SEEN, "No report for " + daysSilent + " days"));
        }

        if (device.firmwareDate() != null
                && device.firmwareDate().isBefore(today.minusYears(OLD_FIRMWARE_YEARS))) {
            issues.add(new Issue(Code.OLD_FIRMWARE, "Firmware dates from " + device.firmwareDate()));
        }
        return issues;
    }
}
