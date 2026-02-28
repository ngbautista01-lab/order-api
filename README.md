# order-api

API REST serverless para gestion de ordenes de compra en Node.js, con arquitectura por capas y preparada para AWS Lambda + API Gateway + DynamoDB.

## Alcance actual

Contextos implementados:
- `Auth`
- `Ordering`

Contextos eliminados por estar vacios:
- `Catalog`
- `Inventory`

## Arquitectura

### AWS runtime

![Arquitectura Order API](docs/architecture-order-api.svg)

### DDD bounded contexts

![DDD Bounded Contexts - Auth y Ordering](docs/ddd-bounded-context-auth-ordering.svg)

Resumen:
- `Auth` gestiona registro, confirmacion, login, usuarios por rol y branch.
- `Ordering` gestiona creacion, consulta y actualizacion de ordenes.
- En AWS real, `Auth` usa Cognito.
- En local, `Auth` usa DynamoDB Local.
- `Ordering` usa DynamoDB tanto en local como en AWS.
- La asignacion de empleados usa SQS en AWS real y fallback local si no existe `ORDER_EMPLOYEE_QUEUE_URL`.

## Requisitos

- Node.js 20+
- npm
- Docker Desktop para la demo local recomendada
- AWS CLI configurado si vas a desplegar o probar AWS real

## Variables de entorno

Minimas para AWS real:

```env
AWS_REGION=us-east-1
AWS_ACCOUNT_ID=933713038012
COGNITO_USER_POOL_ID=us-east-1_xxxxxxxx
COGNITO_CLIENT_ID=xxxxxxxxxxxxxxxxxxxxxxxxxx
COGNITO_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxx
COGNITO_ISSUER_URL=https://cognito-idp.us-east-1.amazonaws.com/us-east-1_xxxxxxxx
ORDER_EMPLOYEE_QUEUE_URL=https://sqs.us-east-1.amazonaws.com/123456789012/order-employee-assignment-dev
ORDER_PENDING_MAX_DAYS=120
```

Variables usadas en local:

```env
AWS_REGION=us-east-1
DYNAMODB_ENDPOINT=http://localhost:8000
```

Notas:
- `ORDERS_TABLE` y `USERS_TABLE` se resuelven desde `serverless.yml`.
- En local no necesitas Cognito real para el flujo offline.
- En AWS real no debes definir `DYNAMODB_ENDPOINT`.

## Ejecutar en local

### Opcion recomendada: Docker

Levanta API + DynamoDB Local:

```bash
docker compose up --build
```

Servicios:
- API: `http://localhost:3000`
- DynamoDB Local: `http://localhost:8000`

Detener:

```bash
docker compose down
```

Detener y borrar datos locales:

```bash
docker compose down -v
```

### Opcion sin Docker

1. Instalar dependencias:

```bash
npm install
```

2. Levantar DynamoDB Local:

```bash
npm run db:local:start
```

3. Crear tablas locales:

```bash
npm run db:create:local
```

4. Levantar API offline:

```bash
npm run dev:offline
```

## Flujo local recomendado

Base URL:

```text
http://localhost:3000
```

Flujo:
1. `POST /auth/register`
2. `POST /auth/confirm`
3. `POST /auth/login`
4. `POST /orders`
5. `GET /orders`
6. `GET /orders/{id}`
7. `PATCH /orders/{id}`

Ejemplo `register`:

```json
{
  "name": "Local",
  "lastname": "Customer",
  "email": "local.customer@orderflow.dev",
  "password": "Test12123!",
  "phone": "+15550000099",
  "address": "Local Street 99",
  "role": "CUSTOMER",
  "branch": "NORTH"
}
```

Ejemplo `confirm`:

```json
{
  "email": "local.customer@orderflow.dev",
  "code": "000000"
}
```

Ejemplo `login`:

```json
{
  "email": "local.customer@orderflow.dev",
  "password": "Test12123!"
}
```

Headers recomendados para rutas protegidas en local:

```text
x-user-id: local.customer@orderflow.dev
x-user-role: CUSTOMER
x-user-status: ACTIVE
x-user-branch: NORTH
```

Importante:
- `serverless-offline` corre con `--noAuth` en local.
- El header `Authorization` no es obligatorio para la demo local.
- Usuarios y ordenes persisten mientras DynamoDB Local siga levantado.

## Endpoints

### Auth

- `POST /auth/register`
- `POST /auth/confirm`
- `POST /auth/login`
- `POST /auth/logout`
- `PATCH /auth/user`
- `DELETE /auth/user`
- `GET /auth/users`
- `GET /auth/users/{id}`

### Orders

- `POST /orders`
- `GET /orders`
- `GET /orders/{id}`
- `PATCH /orders/{id}`
- `DELETE /orders/{id}`

## Postman

Archivos:
- `postman/order-api.postman_collection.json`
- `postman/order-api.local.postman_environment.json`
- `postman/order-api.aws-dev.postman_environment.json`

### Prueba local

1. Importar coleccion y environment local.
2. Seleccionar `order-api-local`.
3. Ejecutar la carpeta `Business Cases (Automated)` en este orden:
- `BC01 Register Public CUSTOMER`
- `BC02 Confirm Registered CUSTOMER`
- `BC03 Login Registered CUSTOMER`
- `BC04 Create Order (CUSTOMER)`
- `BC05 Get Orders (self)`
- `BC06 Get Order By Id (self)`
- `BC07 Update Order Customer Name`
- `BC08 Delete Order (self)`

Notas local:
- Si `businessUserEmail` esta vacio, la coleccion genera uno automaticamente.
- `confirmationCode` queda en `000000` por defecto.

### Prueba AWS real

1. Importar coleccion y environment AWS.
2. Configurar variables reales:
- `baseUrl`
- `businessUserEmail`
- `confirmationCode`
3. Ejecutar la carpeta `Business Cases (Automated)` en el mismo orden.

Notas AWS:
- `businessUserEmail` debe ser un correo real para recibir el codigo de confirmacion.
- `confirmationCode` debe completarse con el codigo recibido antes de correr `BC02`.

## Docker

Archivos:
- [Dockerfile](c:\Users\nayi_\OneDrive\Desktop\aws node\order-api\Dockerfile)
- [docker-compose.yml](c:\Users\nayi_\OneDrive\Desktop\aws node\order-api\docker-compose.yml)

Que hacen:
- levantan `dynamodb-local`
- crean tablas `users` y `orders`
- levantan la API con `serverless-offline`

## Deploy en AWS

1. Exportar variables reales en PowerShell:

```powershell
$env:AWS_REGION="us-east-1"
$env:AWS_ACCOUNT_ID="933713038012"
$env:COGNITO_USER_POOL_ID="us-east-1_XRXEQsAQb"
$env:COGNITO_CLIENT_ID="1se9breht1ena90ki4rsq58sac"
$env:COGNITO_CLIENT_SECRET="TU_SECRET"
$env:COGNITO_ISSUER_URL="https://cognito-idp.us-east-1.amazonaws.com/us-east-1_XRXEQsAQb"
$env:ORDER_EMPLOYEE_QUEUE_URL="https://sqs.us-east-1.amazonaws.com/933713038012/order-employee-assignment-dev"
```

2. Validar configuracion:

```bash
serverless print --stage dev
```

3. Desplegar:

```bash
serverless deploy --stage dev
```

4. Crear tablas si hace falta:

```bash
npm run db:create
```

## Decisiones tecnicas

- Arquitectura por capas: `handlers`, `application`, `domain`, `infrastructure`.
- Validacion HTTP con `zod`.
- Persistencia desacoplada mediante puertos:
  - `AuthPort`
  - `OrderPort`
  - `EmployeeAssignmentPort`
- Mismo repositorio Dynamo para `orders` en local y en AWS.
- `Auth` usa Cognito en cloud y DynamoDB Local en offline.
- Docker como camino principal para demo local reproducible.

## Limitaciones conocidas

- DynamoDB Local y DynamoDB AWS no comparten datos automaticamente.
- En local la autorizacion esta simplificada con `--noAuth`.
- SQS no esta emulado localmente; sin `ORDER_EMPLOYEE_QUEUE_URL` se usa fallback local para asignacion.

## Posibles mejoras futuras

- Emular SQS localmente con LocalStack.
- Agregar GSI en DynamoDB para consultas de usuarios y ordenes mas eficientes.
- Agregar CI/CD y validaciones automáticas.
- Incorporar tracing y dashboards de observabilidad.


