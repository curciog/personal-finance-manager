# Personal Finance Manager

SaaS de finanças pessoais. Interface em inglês, moeda padrão BRL.

## Stack

- Backend: Java 25, Spring Boot 4.2, PostgreSQL 18, Flyway
- Frontend: Angular 22, Angular Material
- Infra: Docker Compose, GitHub Actions

## Segurança

Sessões, limites de tentativas, regras de acesso, validação de entrada e atualização de dependências estão em [docs/security.md](docs/security.md) (em inglês).

## Atrás de um proxy

Os limites de tentativas de login e cadastro são contados pelo endereço do cliente (em IPv6, pela rede `/64`). Atrás de um proxy reverso ou balanceador:

- o proxy deve acrescentar o endereço do cliente ao `X-Forwarded-For` (no nginx, `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`);
- o proxy deve repassar o cabeçalho `Host` original (no nginx, `proxy_set_header Host $http_host;`), que a API compara com o `Origin` nos navegadores sem `Sec-Fetch-Site`;
- se ele não estiver na mesma máquina da API, informe o endereço ou a faixa CIDR dele em `TRUSTED_PROXIES`.

Sem isso, todos os clientes contam como um só.
