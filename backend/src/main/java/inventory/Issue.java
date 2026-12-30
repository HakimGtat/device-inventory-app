package inventory;

/** One reason a computer needs attention. The code is for filtering, the text is for people. */
public record Issue(Code code, String text) {

    public enum Code {
        WINDOWS_UNSUPPORTED,
        WINDOWS_ENDING_SOON,
        WINDOWS_UNKNOWN,
        BASELINE_FAILED,
        BASELINE_INCOMPLETE,
        LOW_DISK,
        NOT_SEEN,
        OLD_FIRMWARE
    }
}
