package inventory;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** The JSON file written by the Windows baseline checker. Fields not listed here are ignored. */
public record BaselineReport(
        @Min(1) @Max(1) int schemaVersion,
        @NotBlank String computerName,
        @NotNull Instant checkedAt,
        @NotEmpty List<@Valid @NotNull Check> checks) {

    public record Check(
            @NotBlank @Size(max = 20) String id,
            @NotBlank @Size(max = 200) String title,
            @NotNull @Pattern(regexp = "pass|fail|unknown") String result,
            @Size(max = 100) String requirement,
            @Size(max = 1000) String found) {
    }
}
