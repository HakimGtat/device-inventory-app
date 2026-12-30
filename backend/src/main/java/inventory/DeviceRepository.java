package inventory;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** All the SQL in the app. Values are always passed as :parameters, never glued into the text. */
@Repository
public class DeviceRepository {

    // LEFT JOIN keeps a computer in the list even when it has no baseline report
    // or its Windows build is missing from the support table.
    private static final String SELECT_DEVICES = """
            SELECT d.*,
                   w.version AS windows_version, w.home_pro_end, w.enterprise_education_end,
                   r.id AS baseline_report_id, r.checked_at AS baseline_checked_at,
                   c.checks_passed, c.checks_failed, c.checks_unknown
            FROM device d
            LEFT JOIN windows_release w ON w.build = d.windows_build
            LEFT JOIN baseline_report r ON r.device_id = d.id
                 AND r.checked_at = (SELECT MAX(checked_at) FROM baseline_report WHERE device_id = d.id)
            LEFT JOIN (SELECT report_id,
                              COUNT(CASE WHEN result = 'pass' THEN 1 END) AS checks_passed,
                              COUNT(CASE WHEN result = 'fail' THEN 1 END) AS checks_failed,
                              COUNT(CASE WHEN result = 'unknown' THEN 1 END) AS checks_unknown
                       FROM baseline_check GROUP BY report_id) c ON c.report_id = r.id
            """;

    private final JdbcClient db;

    public DeviceRepository(JdbcClient db) {
        this.db = db;
    }

    public List<Device> findAll() {
        return db.sql(SELECT_DEVICES + " ORDER BY d.computer_name, d.id").query(Device.class).list();
    }

    public Optional<Device> findById(long id) {
        return db.sql(SELECT_DEVICES + " WHERE d.id = :id").param("id", id).query(Device.class).optional();
    }

    public List<BaselineReport.Check> findChecks(long reportId) {
        return db.sql("""
                SELECT code AS id, title, result, requirement, found
                FROM baseline_check WHERE report_id = :id ORDER BY code
                """).param("id", reportId).query(BaselineReport.Check.class).list();
    }

    /** Updates the computer with this serial number, or adds it. An older report never replaces a newer one. */
    @Transactional
    public void save(DeviceReport report) {
        Optional<Instant> stored = db.sql("SELECT last_seen FROM device WHERE serial_number = :serial")
                .param("serial", report.serialNumber()).query(Instant.class).optional();
        if (stored.isPresent() && stored.get().isAfter(report.collectedAt())) {
            return;
        }
        String sql = stored.isPresent()
                ? """
                  UPDATE device SET computer_name = :computerName, manufacturer = :manufacturer, model = :model,
                      processor = :processor, memory_gb = :memoryGb, disk_total_gb = :diskTotalGb,
                      disk_free_gb = :diskFreeGb, firmware_date = :firmwareDate, windows_name = :windowsName,
                      windows_edition = :windowsEdition, windows_build = :windowsBuild, last_seen = :collectedAt
                  WHERE serial_number = :serialNumber
                  """
                : """
                  INSERT INTO device (serial_number, computer_name, manufacturer, model, processor, memory_gb,
                      disk_total_gb, disk_free_gb, firmware_date, windows_name, windows_edition, windows_build, last_seen)
                  VALUES (:serialNumber, :computerName, :manufacturer, :model, :processor, :memoryGb,
                      :diskTotalGb, :diskFreeGb, :firmwareDate, :windowsName, :windowsEdition, :windowsBuild, :collectedAt)
                  """;
        db.sql(sql).paramSource(report).update();
    }

    /** The checker knows a computer only by name, so this lists every computer with that name. */
    public List<Long> findIdsByName(String computerName) {
        return db.sql("SELECT id FROM device WHERE LOWER(computer_name) = LOWER(:name)")
                .param("name", computerName).query(Long.class).list();
    }

    /** Saves the report and all its checks, or nothing at all if any part fails. */
    @Transactional
    public void saveBaseline(long deviceId, BaselineReport report) {
        var key = new GeneratedKeyHolder();
        db.sql("INSERT INTO baseline_report (device_id, checked_at) VALUES (:device, :checkedAt)")
                .param("device", deviceId)
                .param("checkedAt", report.checkedAt())
                .update(key, "id");
        for (BaselineReport.Check check : report.checks()) {
            db.sql("""
                    INSERT INTO baseline_check (report_id, code, title, result, requirement, found)
                    VALUES (:report, :code, :title, :result, :requirement, :found)
                    """)
                    .param("report", key.getKey()).param("code", check.id()).param("title", check.title())
                    .param("result", check.result()).param("requirement", check.requirement())
                    .param("found", check.found())
                    .update();
        }
    }
}
