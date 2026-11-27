ARG OFFICE_BASE=mtn-splunk-office-mcp:local
FROM ${OFFICE_BASE}
COPY --chown=10001:10001 . /app/templates/
