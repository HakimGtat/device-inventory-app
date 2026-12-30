package inventory;

import java.time.Instant;
import java.time.LocalDate;

/**
 * One computer as stored, joined with its Windows support dates and its newest baseline report.
 * The Windows version and dates are null when the build is not in our table.
 * The baseline fields are null when the computer was never checked.
 */
public record Device(
        long id,
        String serialNumber,
        String computerName,
        String manufacturer,
        String model,
        String processor,
        int memoryGb,
        int diskTotalGb,
        int diskFreeGb,
        LocalDate firmwareDate,
        String windowsName,
        String windowsEdition,
        int windowsBuild,
        Instant lastSeen,
        String windowsVersion,
        LocalDate homeProEnd,
        LocalDate enterpriseEducationEnd,
        Long baselineReportId,
        Instant baselineCheckedAt,
        Integer checksPassed,
        Integer checksFailed,
        Integer checksUnknown) {

    /** Enterprise and Education get updates for a year longer than Home and Pro. */
    public LocalDate supportEnds() {
        boolean longer = windowsEdition.equals("Enterprise") || windowsEdition.equals("Education");
        return longer ? enterpriseEducationEnd : homeProEnd;
    }
}
