terraform {
  required_version = ">= 1.7.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

locals {
  labels = {
    app         = "discere-copiloto-multimodal"
    environment = var.environment
    managed_by  = "terraform"
    compliance  = "ley-18331-uy"
  }
}

# -----------------------------------------------------------------------------
# 1. Least-Privilege Workload Service Account & IAM Bindings
# -----------------------------------------------------------------------------
resource "google_service_account" "app_sa" {
  account_id   = "discere-copiloto-sa"
  display_name = "Discere Copiloto Multimodal Runtime SA"
}

resource "google_project_iam_member" "sa_roles" {
  for_each = toset([
    "roles/cloudsql.client",
    "roles/cloudsql.instanceUser",
    "roles/secretmanager.secretAccessor",
    "roles/aiplatform.user",
    "roles/logging.logWriter",
    "roles/cloudtrace.agent",
    "roles/monitoring.metricWriter",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.app_sa.email}"
}

# -----------------------------------------------------------------------------
# 2. Private Google Cloud Storage Bucket (Evidence Media + Lifecycle Policy)
# -----------------------------------------------------------------------------
resource "google_storage_bucket" "evidences" {
  name                        = "${var.project_id}-${var.service_name}-evidences"
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = !var.deletion_protection
  labels                      = local.labels

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = 90
    }
    action {
      type          = "SetStorageClass"
      storage_class = "NEARLINE"
    }
  }

  lifecycle_rule {
    condition {
      age = 365
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_iam_member" "evidences_app_access" {
  bucket = google_storage_bucket.evidences.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.app_sa.email}"
}

# -----------------------------------------------------------------------------
# 3. Cloud SQL for MySQL 8.0 Enterprise (IAM Auth + PITR Backups)
# -----------------------------------------------------------------------------
resource "google_sql_database_instance" "mysql" {
  name                = "${var.service_name}-mysql-${var.environment}"
  region              = var.region
  database_version    = "MYSQL_8_0"
  deletion_protection = var.deletion_protection

  settings {
    tier              = var.db_tier
    edition           = "ENTERPRISE"
    availability_type = var.environment == "prod" ? "REGIONAL" : "ZONAL"
    disk_autoresize   = true
    user_labels       = local.labels

    database_flags {
      name  = "cloudsql_iam_authentication"
      value = "on"
    }

    database_flags {
      name  = "character_set_server"
      value = "utf8mb4"
    }

    backup_configuration {
      enabled                        = true
      binary_log_enabled             = true
      point_in_time_recovery_enabled = true
      start_time                     = "03:00"
      backup_retention_settings {
        retained_backups = 14
      }
    }

    ip_configuration {
      ipv4_enabled = true
      ssl_mode     = "ENCRYPTED_ONLY"
    }
  }
}

resource "google_sql_database" "copiloto_db" {
  name      = "discere_copiloto"
  instance  = google_sql_database_instance.mysql.name
  charset   = "utf8mb4"
  collation = "utf8mb4_unicode_ci"
}

resource "google_sql_user" "iam_service_account_user" {
  name     = trimsuffix(google_service_account.app_sa.email, ".gserviceaccount.com")
  instance = google_sql_database_instance.mysql.name
  type     = "CLOUD_IAM_SERVICE_ACCOUNT"
}

# -----------------------------------------------------------------------------
# 4. Google Secret Manager (Zero Hardcoded Credentials)
# -----------------------------------------------------------------------------
resource "google_secret_manager_secret" "app_secrets" {
  for_each = toset([
    "discere-jwt-signing-key",
    "discere-media-hmac-key",
    "discere-research-anon-salt",
    "discere-db-url",
  ])
  secret_id = each.value
  labels    = local.labels

  replication {
    auto {}
  }
}

# -----------------------------------------------------------------------------
# 5. Google BigQuery Dataset (Anonymized Research ELT - Ley 18.331)
# -----------------------------------------------------------------------------
resource "google_bigquery_dataset" "research_elt" {
  dataset_id                  = "discere_investigacion_anon"
  friendly_name               = "Discere Investigación Educativa Anonimizada"
  description                 = "Dataset ELT 100% seudonimizado (SHA-256 salted, sin PII) conforme a Ley 18.331 Uruguay."
  location                    = var.region
  default_table_expiration_ms = null
  labels                      = local.labels
}

# -----------------------------------------------------------------------------
# 6. Google Cloud Run v2 Service (Serverless Auto-Scaling Container)
# -----------------------------------------------------------------------------
resource "google_cloud_run_v2_service" "app" {
  name                = var.service_name
  location            = var.region
  deletion_protection = var.deletion_protection
  ingress             = "INGRESS_TRAFFIC_ALL"
  labels              = local.labels

  template {
    service_account = google_service_account.app_sa.email
    scaling {
      min_instance_count = var.min_instances
      max_instance_count = var.max_instances
    }

    volumes {
      name = "cloudsql"
      cloud_sql_instance {
        instances = [google_sql_database_instance.mysql.connection_name]
      }
    }

    containers {
      image = var.container_image

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "2"
          memory = "1Gi"
        }
        cpu_idle = true
      }

      env {
        name  = "ENVIRONMENT"
        value = var.environment
      }
      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }
      env {
        name  = "GOOGLE_CLOUD_LOCATION"
        value = "global"
      }
      env {
        name  = "GOOGLE_GENAI_USE_ENTERPRISE"
        value = "true"
      }
      env {
        name  = "GEMINI_PRIMARY_MODEL"
        value = "gemini-4-hydrogen"
      }
      env {
        name  = "GEMINI_FALLBACK_MODEL"
        value = "gemini-3.5-flash-lite"
      }
      env {
        name  = "GEMINI_TTS_MODEL"
        value = "gemini-3.8-flash-lite-tts"
      }
      env {
        name  = "GCS_BUCKET_NAME"
        value = google_storage_bucket.evidences.name
      }

      volume_mounts {
        name       = "cloudsql"
        mount_path = "/cloudsql"
      }

      startup_probe {
        http_get {
          path = "/health/readiness"
          port = 8080
        }
        initial_delay_seconds = 5
        period_seconds        = 10
        failure_threshold     = 3
      }

      liveness_probe {
        http_get {
          path = "/health/liveness"
          port = 8080
        }
        period_seconds    = 30
        failure_threshold = 3
      }
    }
  }
}

resource "google_cloud_run_v2_service_iam_member" "public_invoker" {
  location = google_cloud_run_v2_service.app.location
  name     = google_cloud_run_v2_service.app.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# -----------------------------------------------------------------------------
# 7. Google Cloud Armor Security Policy (WAF OWASP + DDoS Rate Limiting)
# -----------------------------------------------------------------------------
resource "google_compute_security_policy" "discere_waf" {
  name        = "${var.service_name}-waf-policy"
  description = "Cloud Armor WAF policy protecting Discere · Copiloto Multimodal Educativo against OWASP Top 10 and DDoS."

  rule {
    action   = "deny(403)"
    priority = 1000
    match {
      expr {
        expression = "evaluatePreconfiguredExpr('sqli-v33-stable') || evaluatePreconfiguredExpr('xss-v33-stable')"
      }
    }
    description = "Block OWASP SQLi and XSS attack signatures."
  }

  rule {
    action   = "throttle"
    priority = 2000
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    rate_limit_options {
      conform_action = "allow"
      exceed_action  = "deny(429)"
      enforce_on_key = "IP"
      rate_limit_threshold {
        count        = 120
        interval_sec = 60
      }
    }
    description = "Rate-limit abusive traffic per IP to protect AI FinOps quota."
  }

  rule {
    action   = "allow"
    priority = 2147483647
    match {
      versioned_expr = "SRC_IPS_V1"
      config {
        src_ip_ranges = ["*"]
      }
    }
    description = "Default allow rule after WAF inspection."
  }
}
