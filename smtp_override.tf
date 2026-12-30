# Terraform merges `*_override.tf` into the matching blocks of `deploy.tf`.
# This adds the SMTP secrets to the worker without editing the upstream file.

resource "cloudflare_workers_script" "uptimeflare_worker" {
  # An override replaces the whole argument, so the bindings of `deploy.tf` are repeated here
  bindings = concat([{
    name       = "REMOTE_CHECKER_DO"
    class_name = "RemoteChecker"
    type       = "durable_object_namespace"
    }, {
    name = "UPTIMEFLARE_D1"
    type = "d1"
    id   = cloudflare_d1_database.uptimeflare_d1.id
    }], [
    for name, value in jsondecode(var.SMTP_SECRETS) : {
      name = name
      type = "secret_text"
      text = value
    } if value != null && value != ""
  ])
}
