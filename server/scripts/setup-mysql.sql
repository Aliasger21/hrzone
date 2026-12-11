-- Run this ONCE in MySQL as the root (admin) user to enable MySQL in the HR Zone Virtual Lab.
--
--   Windows / Linux / macOS:   mysql -u root -p < server/scripts/setup-mysql.sql
--   or open it in MySQL Workbench and run it.
--
-- Change the password below, and put the same one in server/.env as MYSQL_PASSWORD.
--
-- The account can ONLY touch databases whose name starts with hrz_lab_ (the throw-away databases
-- the lab creates for each run and drops straight afterwards). It cannot see your real data.

CREATE USER IF NOT EXISTS 'hrzone_lab'@'localhost' IDENTIFIED BY 'change_this_lab_password';
CREATE USER IF NOT EXISTS 'hrzone_lab'@'127.0.0.1' IDENTIFIED BY 'change_this_lab_password';

-- The backslash keeps "_" from acting as a wildcard.
GRANT ALL PRIVILEGES ON `hrz\_lab\_%`.* TO 'hrzone_lab'@'localhost';
GRANT ALL PRIVILEGES ON `hrz\_lab\_%`.* TO 'hrzone_lab'@'127.0.0.1';
FLUSH PRIVILEGES;

-- Optional: keep runaway queries short (MySQL 8.0 only).
-- ALTER USER 'hrzone_lab'@'localhost' WITH MAX_QUERIES_PER_HOUR 0 MAX_USER_CONNECTIONS 5;
