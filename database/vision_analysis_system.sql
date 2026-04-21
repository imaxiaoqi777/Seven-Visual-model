-- Seven 视觉模型数据库初始化脚本
-- Database: vision_analysis_system
-- Charset: utf8mb4
--
-- 说明：
-- 1. 该文件只包含表结构和默认种子数据。
-- 2. 不包含本地运行产生的告警截图、历史记录等业务数据，适合随开源项目提交。
-- 3. 项目运行时也会通过 lib/db.ts 自动创建相同的数据库和表。

CREATE DATABASE IF NOT EXISTS `vision_analysis_system`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `vision_analysis_system`;

CREATE TABLE IF NOT EXISTS `threat_configs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `object_label` VARCHAR(120) NOT NULL UNIQUE,
  `display_name` VARCHAR(120) NOT NULL,
  `threat_level` ENUM('none', 'low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'none',
  `alert_message` VARCHAR(255) NOT NULL DEFAULT '',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `threat_snapshots` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `object_label` VARCHAR(120) NOT NULL,
  `display_name` VARCHAR(120) NOT NULL,
  `threat_level` ENUM('low', 'medium', 'high', 'critical') NOT NULL,
  `alert_message` VARCHAR(255) NOT NULL,
  `confidence` DECIMAL(5, 4) NOT NULL,
  `image_data` LONGTEXT NOT NULL,
  `detected_objects` JSON NULL,
  `captured_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_captured_at` (`captured_at`),
  INDEX `idx_object_label` (`object_label`),
  INDEX `idx_threat_level` (`threat_level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_events` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `event_type` VARCHAR(80) NOT NULL,
  `event_payload` JSON NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cameras` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `location` VARCHAR(160) NOT NULL DEFAULT '',
  `source_type` ENUM('browser', 'rtsp', 'http') NOT NULL DEFAULT 'browser',
  `stream_url` VARCHAR(500) NOT NULL DEFAULT '',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `detection_records` (
  `id` BIGINT AUTO_INCREMENT PRIMARY KEY,
  `camera_id` INT NULL,
  `camera_name` VARCHAR(120) NOT NULL DEFAULT '本地摄像头',
  `object_label` VARCHAR(120) NOT NULL,
  `display_name` VARCHAR(120) NOT NULL,
  `threat_level` ENUM('none', 'low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'none',
  `confidence` DECIMAL(5, 4) NOT NULL,
  `entered_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `exited_at` TIMESTAMP NULL DEFAULT NULL,
  `duration_ms` BIGINT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_record_entered_at` (`entered_at`),
  INDEX `idx_record_object_label` (`object_label`),
  INDEX `idx_record_camera_id` (`camera_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `threat_configs`
  (`object_label`, `display_name`, `threat_level`, `alert_message`, `enabled`)
VALUES
  ('person', '行人', 'medium', '检测到人员进入监控区域', 1),
  ('car', '车辆', 'low', '检测到车辆经过', 1),
  ('bus', '公交车', 'low', '检测到大型车辆经过', 1),
  ('truck', '卡车', 'medium', '检测到货运车辆进入区域', 1),
  ('bicycle', '自行车', 'low', '检测到自行车经过', 1),
  ('motorcycle', '摩托车', 'medium', '检测到摩托车进入区域', 1),
  ('knife', '刀具', 'critical', '检测到刀具，高危告警', 1),
  ('scissors', '剪刀', 'high', '检测到尖锐物品', 1),
  ('cell phone', '手机', 'none', '检测到手机', 1),
  ('laptop', '笔记本电脑', 'none', '检测到笔记本电脑', 1);

INSERT INTO `cameras`
  (`id`, `name`, `location`, `source_type`, `stream_url`, `enabled`)
VALUES
  (1, '本地摄像头', '浏览器设备', 'browser', '', 1)
ON DUPLICATE KEY UPDATE `id` = `id`;
