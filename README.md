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
- Los requerimientos minimos de la prueba estan cubiertos por el modulo `Ordering`; `Auth` es una extension adicional.
- En AWS real, `Auth` usa Cognito.
- En local, `Auth` usa DynamoDB Local.
- `Ordering` usa DynamoDB tanto en local como en AWS.
- La asignacion de empleados usa SQS en AWS real y fallback local si no existe `ORDER_EMPLOYEE_QUEUE_URL`.

### Implementacion real

- El codigo fuente vive en `src/` y se compila a `dist/` antes de desplegar en AWS.
- `serverless.yml` publica handlers desde `dist/modules/...`, por lo que `npm run build` es parte del flujo de deploy.
- En AWS, API Gateway protege `Auth` y `Orders` con JWT authorizer de Cognito.
- En local, `serverless-offline` corre con `--noAuth`; la identidad se resuelve por headers y los usuarios se persisten en DynamoDB Local.
- `Ordering` siempre persiste en DynamoDB; en local solo cambia la asignacion de empleados, que usa fallback en memoria cuando no hay SQS.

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
3. Para un flujo automatizado usar `Business Cases (Local Basic)`.
4. Para pruebas manuales o exploratorias usar las carpetas `Auth` y `Ordering`.

Notas local:
- `Business Cases (Local Basic)` es el flujo end-to-end que valida register, confirm, login y CRUD de ordenes.
- `Business Cases (Ordering Only)` y `Business Cases (Automated)` dependen de usuarios seed/Cognito y no son el flujo principal para local.
- En local, `confirmationCode` sigue siendo `000000`.

### Prueba AWS real

1. Reimportar la coleccion y el environment AWS desde `postman/` para asegurar que Postman tome las variables mas recientes.
2. Seleccionar el environment `order-api-aws-dev`.
3. Confirmar o ajustar variables seed del environment:
- `baseUrl`
- `loginEmail`
- `loginPassword`
- `customerLoginEmail`
- `customerLoginPassword`
- `managerLoginEmail`
- `managerLoginPassword`
- `employeeLoginEmail`
- `employeeLoginPassword`
Valores validados actualmente en Cognito:
- `loginEmail=admin02@orderflow.dev`
- `customerLoginEmail=customer.north.01@orderflow.dev`
- `managerLoginEmail=manager.north.01@orderflow.dev`
- `employeeLoginEmail=employee.north.06@orderflow.dev`
4. Ejecutar segun el objetivo:
- `Business Cases (Automated)`: flujo mixto auth + ordering con usuarios seed.
- `Business Cases (Ordering Only)`: evaluacion del modulo de ordenes por rol, branch y status.
- `Business Cases (Extra Coverage)`: funciones complementarias que no quedan en el flujo principal de ordenes.

Notas AWS:
- `Business Cases (Ordering Only)` esta pensada para evaluacion puntual de `Ordering`.
- Ese flujo cubre customer, admin, manager y employee; ademas filtros por `status`, `employeeBranch` y `customerId`.
- Si alguno de los usuarios seed no existe en Cognito, ajusta el email/password de esa variable en el environment AWS.
- Los casos de registro publico (`publicEmail`, `publicManagerEmail`, `businessUserEmail`) no usan usuarios seed; para ejecutarlos en AWS debes colocar correos nuevos antes de correr esas requests.
- `Business Cases (Local Basic)` es local-only y falla intencionalmente si se ejecuta contra AWS.
- Si Postman no muestra las variables nuevas del environment, vuelve a importarlo.

## Docker

Archivos:
- `Dockerfile`
- `docker-compose.yml`

Que hacen:
- levantan `dynamodb-local`
- crean tablas `users` y `orders`
- compilan TypeScript a `dist/`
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
npm run print:aws
```

3. Desplegar:

```bash
npm run deploy:aws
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
- Agregar CI/CD y validaciones automaticas.
- Incorporar tracing y dashboards de observabilidad.
