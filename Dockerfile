# Single custom image bundling Frappe, local erpnext-repo, and local Healthcare
FROM frappe/erpnext:develop

USER frappe
WORKDIR /home/frappe/frappe-bench

# Replace erpnext with local erpnext-repo and add local Healthcare app
RUN rm -rf /home/frappe/frappe-bench/apps/erpnext
COPY --chown=frappe:0 erpnext-repo /home/frappe/frappe-bench/apps/erpnext
COPY --chown=frappe:0 Healthcare /home/frappe/frappe-bench/apps/healthcare

# Register apps, install Python requirements, and preserve base assets
RUN ls -1 apps > sites/apps.txt && \
    rm -rf /home/frappe/frappe-bench/sites/assets && \
    mv /home/frappe/frappe-bench/assets /home/frappe/frappe-bench/sites/assets && \
    ln -sfn /home/frappe/frappe-bench/apps/frappe/frappe/public /home/frappe/frappe-bench/sites/assets/frappe && \
    ln -sfn /home/frappe/frappe-bench/apps/erpnext/erpnext/public /home/frappe/frappe-bench/sites/assets/erpnext && \
    ln -sfn /home/frappe/frappe-bench/apps/healthcare/healthcare/public /home/frappe/frappe-bench/sites/assets/healthcare && \
    bench pip install --no-cache-dir flit_core && \
    bench pip install --no-cache-dir --no-build-isolation -e apps/erpnext -e apps/healthcare

RUN cd /home/frappe/frappe-bench/apps/erpnext && yarn install && \
    cd /home/frappe/frappe-bench/apps/healthcare/patient_portal && yarn install

RUN cd /home/frappe/frappe-bench && \
    echo '{"socketio_port": 9000}' > sites/common_site_config.json && \
    cd /home/frappe/frappe-bench/apps/frappe && node esbuild --production --apps erpnext,healthcare && \
    cd /home/frappe/frappe-bench/apps/healthcare/patient_portal && yarn build && \
    cd /home/frappe/frappe-bench && \
    echo '{}' > sites/common_site_config.json && \
    rm -rf /home/frappe/frappe-bench/assets && \
    mv /home/frappe/frappe-bench/sites/assets /home/frappe/frappe-bench/assets && \
    chmod -R g=u /home/frappe/frappe-bench/apps /home/frappe/frappe-bench/assets /home/frappe/frappe-bench/sites
