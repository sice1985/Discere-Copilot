output "cloud_run_service_url" {
  description = "HTTPS endpoint of the Discere · Copiloto Multimodal Educativo Cloud Run v2 service."
  value       = google_cloud_run_v2_service.app.uri
}

output "cloud_sql_connection_name" {
  description = "Cloud SQL MySQL 8.0 connection name."
  value       = google_sql_database_instance.mysql.connection_name
}

output "gcs_evidences_bucket" {
  description = "Private Google Cloud Storage bucket for student multimodal evidence."
  value       = google_storage_bucket.evidences.name
}

output "bigquery_research_dataset" {
  description = "Anonymized BigQuery dataset for Ley 18.331 longitudinal research."
  value       = google_bigquery_dataset.research_elt.dataset_id
}

output "cloud_armor_policy_name" {
  description = "Cloud Armor WAF security policy name."
  value       = google_compute_security_policy.discere_waf.name
}

output "service_account_email" {
  description = "Least-privilege runtime Service Account email."
  value       = google_service_account.app_sa.email
}
