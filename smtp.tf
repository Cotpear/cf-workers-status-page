# Used by `smtp_override.tf`
variable "SMTP_SECRETS" {
  # JSON object, read from $TF_VAR_SMTP_SECRETS
  type      = string
  default   = "{}"
  sensitive = true
}
