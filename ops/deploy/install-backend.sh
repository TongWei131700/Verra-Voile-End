#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 && $# == 0 ]]
getent passwd verra-api >/dev/null || useradd --system --user-group --home-dir /nonexistent --shell /usr/sbin/nologin verra-api
install -d -m 0755 -o verra-deploy -g verra-deploy /var/www/verra-api-releases{,/versions}
install -d -m 0755 /etc/verra-api
install -d -m 0700 /var/backups/verra-deploy
source_dir=$(dirname -- "$(realpath -- "$0")")
install -m 0755 "$source_dir"/{release-backend,cutover-backend} /usr/local/libexec/verra-deploy/
install -m 0644 "$source_dir"/{build-backend.sh,backend-functions} /usr/local/libexec/verra-deploy/
install -m 0644 "$source_dir/verra-api.service" /etc/systemd/system/
printf '%s\n' 'NODE_ENV=production' 'PORT=3000' > /etc/verra-api/process.env

rule=$(mktemp)
printf '%s\n' 'verra-deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart verra-api.service' > "$rule"
visudo -cf "$rule"
install -m 0440 "$rule" /etc/sudoers.d/verra-api-release
rm "$rule"

uploads=/var/www/verra-voile-end/uploads
find "$uploads" -type d -printf '%m %U %G %p\n' > "/var/backups/verra-deploy/uploads-permissions-$(date +%s)"
for dir in "$uploads" "$uploads/cache" "$uploads/cache/images" "$uploads/tmp" "$uploads/crawled"; do
  if [[ -d $dir && ! -L $dir ]]; then
    chgrp verra-api "$dir"
    chmod g+ws "$dir"
  fi
done
systemd-analyze verify verra-api.service
systemctl daemon-reload
