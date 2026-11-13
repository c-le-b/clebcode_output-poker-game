#!/usr/bin/env bash
# ------------------------------------------------------------------------------
# OPTIONAL host-side firewall: block the casino container from reaching the LAN
# (RFC1918 private ranges) while still allowing internet + the published 8085.
#
# Docker cannot express "internet yes, LAN no" in compose alone, so egress
# filtering is done here via the DOCKER-USER iptables chain (evaluated before
# Docker's own rules). Run this ON THE HOST after `docker compose up`.
#
#   sudo ./docker/harden-egress.sh          # apply
#   sudo ./docker/harden-egress.sh --remove # revert
#
# NOTE: this drops traffic from Docker bridge networks to private ranges but
# PRESERVES intra-Docker traffic (so DNS + nginx->node still work) and
# established/return traffic for your outbound internet connections.
# ------------------------------------------------------------------------------
set -euo pipefail

CHAIN="DOCKER-USER"
PRIVATE_NETS=("10.0.0.0/8" "172.16.0.0/12" "192.168.0.0/16" "169.254.0.0/16")
# Docker's own bridge space — keep this reachable so containers can talk to each
# other and to the embedded DNS. Adjust if you use a custom bridge subnet.
DOCKER_NETS=("172.16.0.0/12")

apply() {
  # 1) Always allow established/related return traffic.
  iptables -I "$CHAIN" 1 -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN

  # 2) Allow traffic that stays inside Docker's bridge subnets (DNS, nginx->node).
  for net in "${DOCKER_NETS[@]}"; do
    iptables -I "$CHAIN" 2 -d "$net" -j RETURN
  done

  # 3) Drop anything else destined for a private (LAN) range.
  for net in "${PRIVATE_NETS[@]}"; do
    iptables -A "$CHAIN" -d "$net" -j DROP
  done
  echo "[harden-egress] LAN egress blocked; internet + 8085 still allowed."
}

remove() {
  # Flush our additions by matching them out (best-effort; ignores misses).
  for net in "${PRIVATE_NETS[@]}"; do
    iptables -D "$CHAIN" -d "$net" -j DROP 2>/dev/null || true
  done
  for net in "${DOCKER_NETS[@]}"; do
    iptables -D "$CHAIN" -d "$net" -j RETURN 2>/dev/null || true
  done
  iptables -D "$CHAIN" -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN 2>/dev/null || true
  echo "[harden-egress] rules removed."
}

case "${1:-}" in
  --remove|-r) remove ;;
  *)           apply  ;;
esac
