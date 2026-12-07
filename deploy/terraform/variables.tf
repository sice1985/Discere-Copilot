variable "project_id" {
  description = "Google Cloud Project ID for Discere · Copiloto Multimodal Educativo."
  type        = string
}

variable "region" {
  description = "Primary GCP region closest to Uruguay (São Paulo)."
  type        = string
  default     = "southamerica-east1"
}

variable "environment" {
  description = "Deployment environment (dev, testing, preprod, prod)."
  type        = string
  default     = "prod"
}

variable "service_name" {
  description = "Base name for Cloud Run service and supporting resources."
  type        = string
  default     = "discere-copiloto-multimodal"
}

variable "container_image" {
  description = "Full Artifact Registry container image URI."
  type        = string
  default     = "southamerica-east1-docker.pkg.dev/PROJECT_ID/discere-copiloto/discere-copiloto-multimodal:latest"
}

variable "db_tier" {
  description = "Cloud SQL MySQL 8.0 machine tier."
  type        = string
  default     = "db-custom-2-7680"
}

variable "deletion_protection" {
  description = "Enable deletion protection for production Cloud SQL and Cloud Run."
  type        = bool
  default     = true
}

variable "min_instances" {
  description = "Minimum Cloud Run instances (0 for cost-zero idle in dev/demo, 1+ in prod)."
  type        = number
  default     = 0
}

variable "max_instances" {
  description = "Maximum Cloud Run auto-scaling instances."
  type        = number
  default     = 50
}
