-- One row per computer. The serial number identifies it, because names can change.
CREATE TABLE device (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    serial_number  VARCHAR(100) NOT NULL UNIQUE,
    computer_name  VARCHAR(100) NOT NULL,
    manufacturer   VARCHAR(200) NOT NULL,
    model          VARCHAR(200) NOT NULL,
    processor      VARCHAR(200) NOT NULL,
    memory_gb      INT NOT NULL,
    disk_total_gb  INT NOT NULL,
    disk_free_gb   INT NOT NULL,
    firmware_date  DATE,
    windows_name   VARCHAR(200) NOT NULL,
    windows_edition VARCHAR(100) NOT NULL,
    windows_build  INT NOT NULL,
    last_seen      TIMESTAMP(3) WITH TIME ZONE NOT NULL
);
CREATE INDEX device_name ON device (computer_name);

-- One row per run of the Windows baseline checker, linked to its computer.
CREATE TABLE baseline_report (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    device_id  BIGINT NOT NULL REFERENCES device (id) ON DELETE CASCADE,
    checked_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    UNIQUE (device_id, checked_at)
);

-- One row per check in a report.
CREATE TABLE baseline_check (
    report_id   BIGINT NOT NULL REFERENCES baseline_report (id) ON DELETE CASCADE,
    code        VARCHAR(20) NOT NULL,
    title       VARCHAR(200) NOT NULL,
    result      VARCHAR(10) NOT NULL CHECK (result IN ('pass', 'fail', 'unknown')),
    requirement VARCHAR(100),
    found       VARCHAR(1000),
    PRIMARY KEY (report_id, code)
);

-- The last day each Windows version gets security updates.
CREATE TABLE windows_release (
    build                    INT PRIMARY KEY,
    version                  VARCHAR(50) NOT NULL,
    home_pro_end             DATE NOT NULL,
    enterprise_education_end DATE NOT NULL
);
