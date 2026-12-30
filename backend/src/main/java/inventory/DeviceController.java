package inventory;

import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** The web addresses of the app. GET reads, POST adds. */
@RestController
@RequestMapping("/api")
public class DeviceController {

    /** One line in the list on the page. */
    public record DeviceRow(long id, String computerName, String serialNumber, String manufacturer, String model,
                            String windows, LocalDate supportEnds, Instant lastSeen, Baseline baseline,
                            List<Issue> issues) {
    }

    public record Baseline(Instant checkedAt, int passed, int failed, int unknown) {
    }

    /** Everything about one computer. */
    public record DeviceDetails(DeviceRow summary, String processor, int memoryGb, int diskTotalGb, int diskFreeGb,
                                LocalDate firmwareDate, int windowsBuild, List<BaselineReport.Check> checks) {
    }

    private final DeviceRepository devices;
    private final DeviceRules rules;
    private final Clock clock;

    public DeviceController(DeviceRepository devices, DeviceRules rules, Clock clock) {
        this.devices = devices;
        this.rules = rules;
        this.clock = clock;
    }

    @GetMapping("/devices")
    public List<DeviceRow> list() {
        return devices.findAll().stream().map(this::toRow).toList();
    }

    @GetMapping("/devices/{id}")
    public DeviceDetails details(@PathVariable long id) {
        Device d = devices.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No device with this id"));
        var checks = d.baselineReportId() == null
                ? List.<BaselineReport.Check>of() : devices.findChecks(d.baselineReportId());
        return new DeviceDetails(toRow(d), d.processor(), d.memoryGb(), d.diskTotalGb(), d.diskFreeGb(),
                d.firmwareDate(), d.windowsBuild(), checks);
    }

    @PostMapping("/device-reports")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void receiveDevice(@Valid @RequestBody DeviceReport report) {
        rejectFutureDate(report.collectedAt());
        devices.save(report);
    }

    @PostMapping("/baseline-reports")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void receiveBaseline(@Valid @RequestBody BaselineReport report) {
        rejectFutureDate(report.checkedAt());
        List<Long> matches = devices.findIdsByName(report.computerName());
        if (matches.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "Send the device report first: no device is named " + report.computerName());
        }
        if (matches.size() > 1) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "More than one device is named " + report.computerName());
        }
        try {
            devices.saveBaseline(matches.getFirst(), report);
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This report was already sent, or it lists a check twice");
        }
    }

    /**
     * The newest report wins. One from a PC whose clock runs ahead would hide every later report,
     * so it is refused. Five minutes covers clocks that are only slightly off.
     */
    private void rejectFutureDate(Instant date) {
        if (date.isAfter(clock.instant().plus(Duration.ofMinutes(5)))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The report is dated in the future. Check the clock of the PC that sent it");
        }
    }

    private DeviceRow toRow(Device d) {
        String windows = d.windowsVersion() == null ? d.windowsName() : d.windowsVersion() + " " + d.windowsEdition();
        Baseline baseline = d.baselineReportId() == null ? null
                : new Baseline(d.baselineCheckedAt(), d.checksPassed(), d.checksFailed(), d.checksUnknown());
        return new DeviceRow(d.id(), d.computerName(), d.serialNumber(), d.manufacturer(), d.model(), windows,
                d.supportEnds(), d.lastSeen(), baseline, rules.check(d));
    }
}
