-- MariaDB initial setup
-- Run as root/admin: mysql -u root -p < setup_db.sql

CREATE DATABASE IF NOT EXISTS ma_dashboard
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'ma_dashboard'@'localhost'
    IDENTIFIED BY 'changeme';

GRANT ALL PRIVILEGES ON ma_dashboard.*
    TO 'ma_dashboard'@'localhost';

FLUSH PRIVILEGES;

-- Tables are created automatically by SQLModel on first app startup.
-- No manual CREATE TABLE statements needed.
