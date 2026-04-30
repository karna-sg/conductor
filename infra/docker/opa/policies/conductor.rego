package conductor

# Baseline policy for Conductor local-dev OPA instance.
#
# Real policies land in Phase 3 (plan P3-3). For now we ship the default-allow
# case + a single denylist rule as an end-to-end smoke test.

default allow := false

# Allow any tool call not explicitly denied.
allow if not deny[_]

# Deny destructive k8s namespace operations (mirrors plan §6 example).
deny contains msg if {
  input.tool == "kubectl.delete"
  input.args.resource == "namespace"
  msg := "kubectl cannot delete namespaces — policy denylist"
}
