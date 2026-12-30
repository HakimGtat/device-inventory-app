package inventory;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** Sends real requests through the whole back end, with a database in memory. */
@SpringBootTest(properties = {
        "inventory.api-key=test-key-0123456789",
        "spring.datasource.url=jdbc:h2:mem:test"})
@AutoConfigureMockMvc
@Transactional // each test's data is undone afterwards
class DeviceApiTest {

    @TestConfiguration
    static class FixedClock {
        @Bean
        @Primary
        Clock testClock() {
            return Clock.fixed(Instant.parse("2026-12-29T12:00:00Z"), ZoneOffset.UTC);
        }
    }

    @Autowired
    private MockMvc web;

    private static String device(String serial, String name, String collectedAt, int free) {
        return """
                {"schemaVersion":1,"collectedAt":"%s","serialNumber":"%s","computerName":"%s",
                 "manufacturer":"Example Maker","model":"Laptop 14","processor":"Example CPU","memoryGb":16,
                 "diskTotalGb":500,"diskFreeGb":%d,"firmwareDate":"2026-03-01",
                 "windowsName":"Microsoft Windows 11 Pro","windowsEdition":"Professional","windowsBuild":26200}
                """.formatted(collectedAt, serial, name, free);
    }

    // The same shape the Windows baseline checker writes, including fields this app does not use.
    private static String baseline(String name, String checkedAt, String second) {
        return """
                {"schemaVersion":1,"computerName":"%s","manufacturer":"Example Maker","model":"Laptop 14",
                 "checkedAt":"%s","checks":[
                  {"id":"BL-01","title":"System drive is encrypted","result":"pass","requirement":"1.4","found":"On"},
                  {"id":"BL-02","title":"Firewall is on","result":"%s","requirement":"1.7.2","found":"Off for: Public"}]}
                """.formatted(name, checkedAt, second);
    }

    private ResultActions send(String path, String json) throws Exception {
        return web.perform(post("/api/" + path).header("X-Api-Key", "test-key-0123456789")
                .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void storesADeviceAndItsBaseline() throws Exception {
        send("device-reports", device("S1", "PC-1", "2026-12-28T10:00:00Z", 200)).andExpect(status().isNoContent());
        send("baseline-reports", baseline("pc-1", "2026-12-28T11:00:00Z", "fail")).andExpect(status().isNoContent());

        web.perform(get("/api/devices")).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].windows").value("Windows 11 25H2 Professional"))
                .andExpect(jsonPath("$[0].lastSeen").value("2026-12-28T10:00:00Z"))
                .andExpect(jsonPath("$[0].baseline.passed").value(1))
                .andExpect(jsonPath("$[0].baseline.failed").value(1))
                .andExpect(jsonPath("$[0].issues[*].code", contains("BASELINE_FAILED")));
    }

    @Test
    void newestBaselineWins() throws Exception {
        send("device-reports", device("S1", "PC-1", "2026-12-28T10:00:00Z", 200));
        send("baseline-reports", baseline("PC-1", "2026-12-28T11:00:00Z", "pass")).andExpect(status().isNoContent());
        send("baseline-reports", baseline("PC-1", "2026-12-01T11:00:00Z", "fail")).andExpect(status().isNoContent());
        web.perform(get("/api/devices")).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].baseline.failed").value(0));
    }

    @Test
    void secondReportUpdatesInsteadOfAddingARow() throws Exception {
        send("device-reports", device("S1", "OLD-NAME", "2026-12-01T10:00:00Z", 200));
        send("device-reports", device("S1", "NEW-NAME", "2026-12-28T10:00:00Z", 200));
        send("device-reports", device("S1", "LATE-MAIL", "2026-12-10T10:00:00Z", 200));
        web.perform(get("/api/devices")).andExpect(jsonPath("$[*].computerName", contains("NEW-NAME")));
    }

    @Test
    void detailsListTheChecks() throws Exception {
        send("device-reports", device("S1", "PC-1", "2026-12-28T10:00:00Z", 200));
        send("baseline-reports", baseline("PC-1", "2026-12-28T11:00:00Z", "unknown"));
        String list = web.perform(get("/api/devices")).andReturn().getResponse().getContentAsString();
        String id = list.replaceAll("(?s).*?\"id\":(\\d+).*", "$1");
        web.perform(get("/api/devices/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.memoryGb").value(16))
                .andExpect(jsonPath("$.checks[*].result", contains("pass", "unknown")));
        web.perform(get("/api/devices/999999")).andExpect(status().isNotFound());
    }

    @Test
    void rejectsWritesWithoutTheKey() throws Exception {
        String body = device("S1", "PC-1", "2026-12-28T10:00:00Z", 200);
        web.perform(post("/api/device-reports").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        web.perform(post("/api/device-reports").header("X-Api-Key", "wrong")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized());
        web.perform(get("/api/devices")).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void rejectsBadData() throws Exception {
        send("device-reports", device("", "PC-1", "2026-12-28T10:00:00Z", 200)).andExpect(status().isBadRequest());
        send("device-reports", device("S1", "PC-1", "2026-12-28T10:00:00Z", -5)).andExpect(status().isBadRequest());
        send("device-reports", device("S1", "PC-1", "2026-12-28T10:00:00Z", 200));
        send("baseline-reports", baseline("PC-1", "2026-12-28T11:00:00Z", "maybe")).andExpect(status().isBadRequest());
    }

    @Test
    void rejectsReportsFromTheFuture() throws Exception {
        send("device-reports", device("S1", "PC-1", "2027-06-01T10:00:00Z", 200)).andExpect(status().isBadRequest());
        send("device-reports", device("S1", "PC-1", "2026-12-29T12:03:00Z", 200)).andExpect(status().isNoContent());
        send("baseline-reports", baseline("PC-1", "2027-06-01T10:00:00Z", "pass")).andExpect(status().isBadRequest());
    }

    @Test
    void baselineNeedsExactlyOneMatchingDevice() throws Exception {
        String report = baseline("PC-1", "2026-12-28T11:00:00Z", "pass");
        send("baseline-reports", report).andExpect(status().isNotFound());
        send("device-reports", device("S1", "PC-1", "2026-12-28T10:00:00Z", 200));
        send("baseline-reports", report).andExpect(status().isNoContent());
        send("baseline-reports", report).andExpect(status().isConflict());
        send("device-reports", device("S2", "PC-1", "2026-12-28T10:00:00Z", 200));
        send("baseline-reports", baseline("PC-1", "2026-12-28T12:00:00Z", "pass")).andExpect(status().isConflict());
    }
}
