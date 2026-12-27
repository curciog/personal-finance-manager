# Personal Finance Manager

Personal finance SaaS. The interface is in English and the default currency is BRL.

## Stack

- Backend: Java 25, Spring Boot 4.2, PostgreSQL 18, Flyway
- Frontend: Angular 22, Angular Material
- Infra: Docker Compose, GitHub Actions

## Security

Sessions, attempt limits, access rules, input validation and dependency updates are described in [docs/security.md](docs/security.md).

## Behind a proxy

The limits on login and registration attempts are counted by the client address (in IPv6, by its `/64` network). Behind a reverse proxy or load balancer:

- the proxy must append the client address to `X-Forwarded-For` (in nginx, `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`);
- the proxy must pass on the original `Host` header (in nginx, `proxy_set_header Host $http_host;`), which the API compares with `Origin` in browsers without `Sec-Fetch-Site`;
- if it does not run on the same machine as the API, put its address or CIDR range in `TRUSTED_PROXIES`.

Without this, all clients count as one.
