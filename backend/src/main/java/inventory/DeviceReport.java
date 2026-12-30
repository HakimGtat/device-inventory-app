package inventory;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;

/** What the PowerShell collector sends about one computer. */
public record DeviceReport(
        @Min(1) @Max(1) int schemaVersion,
        @NotNull Instant collectedAt,
        @NotBlank @Size(max = 100) String serialNumber,
        @NotBlank @Size(max = 100) String computerName,
        @NotBlank @Size(max = 200) String manufacturer,
        @NotBlank @Size(max = 200) String model,
        @NotBlank @Size(max = 200) String processor,
        @Positive int memoryGb,
        @Positive int diskTotalGb,
        @PositiveOrZero int diskFreeGb,
        LocalDate firmwareDate,
        @NotBlank @Size(max = 200) String windowsName,
        @NotBlank @Size(max = 100) String windowsEdition,
        @Positive int windowsBuild) {
}
