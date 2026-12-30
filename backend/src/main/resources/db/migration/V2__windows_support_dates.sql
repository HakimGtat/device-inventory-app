-- Source: https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information
-- Read 2026-12-29. Add a new migration (V3, V4...) when Microsoft releases a version.
INSERT INTO windows_release (build, version, home_pro_end, enterprise_education_end) VALUES
    (19045, 'Windows 10 22H2', '2025-10-14', '2025-10-14'),
    (22631, 'Windows 11 23H2', '2025-11-11', '2026-11-10'),
    (26100, 'Windows 11 24H2', '2026-10-13', '2027-10-12'),
    (26200, 'Windows 11 25H2', '2027-10-12', '2028-10-10'),
    (26300, 'Windows 11 26H2', '2028-10-10', '2029-10-09'),
    (28000, 'Windows 11 26H1', '2028-03-14', '2029-03-13');
