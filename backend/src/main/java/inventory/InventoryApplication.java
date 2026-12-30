package inventory;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class InventoryApplication {

    public static void main(String[] args) {
        SpringApplication.run(InventoryApplication.class, args);
    }

    /** The rules ask this clock for today's date, so tests can use a fixed day. */
    @Bean
    Clock clock() {
        return Clock.systemDefaultZone();
    }
}
