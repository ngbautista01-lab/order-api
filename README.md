# order-api

API REST serverless para gestion de ordenes de compra en Node.js, con arquitectura por capas (handler/application/domain/infrastructure) y preparada para AWS Lambda + API Gateway + DynamoDB.

## Requisitos

- Node.js 20+
- npm
- (Opcional) AWS CLI configurado si quieres probar contra servicios reales de AWS

## Ejecutar en local

### 1) Instalar dependencias

```bash
npm install
```

### 2) Variables de entorno minimas

```env
AWS_REGION=us-east-1
AWS_ACCOUNT_ID=933713038012
COGNITO_ISSUER_URL=https://cognito-idp.us-east-1.amazonaws.com/us-east-1_xxxxxxxx
COGNITO_USER_POOL_ID=us-east-1_xxxxxxxx
COGNITO_CLIENT_ID=xxxxxxxxxxxxxxxxxxxxxxxxxx
COGNITO_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxx
ORDER_EMPLOYEE_QUEUE_URL=https://sqs.us-east-1.amazonaws.com/123456789012/order-employee-assignment-dev
ORDER_PENDING_MAX_DAYS=120
USE_IN_MEMORY_AUTH=false
USE_IN_MEMORY_ORDERING=false
```

Notas:
- `ORDERS_TABLE` se resuelve como `${service}-${stage}-orders` por `serverless.yml`.
- Si usas un App Client de Cognito sin secret, deja `COGNITO_CLIENT_SECRET` vacio.

### 3) Crear tabla DynamoDB (si no existe)

```bash
npm run db:create
```

### 4) Probar rapido sin AWS real

Modo local completo (sin Cognito/SQS/Dynamo reales):

```bash
set USE_IN_MEMORY_AUTH=true
set USE_IN_MEMORY_ORDERING=true
```

En PowerShell:

```powershell
$env:USE_IN_MEMORY_AUTH="true"
$env:USE_IN_MEMORY_ORDERING="true"
```

Luego:

```bash
npm test
```

Tambien puedes invocar handlers localmente con esos flags sin depender de AWS real.

### 5) Invocar funciones localmente (Serverless)

```bash
npx serverless print --stage dev
npx serverless invoke local -f orderGetAll --stage dev --data '{"headers":{"x-user-id":"u1","x-user-role":"ADMIN"}}'
```

### 6) Levantar API HTTP local con serverless-offline

Instala dependencias (incluye `serverless-offline`):

```bash
npm install
```

Levanta la API:

```bash
npm run dev:offline
```

Base URL local:

```text
http://localhost:3000
```

## Endpoints principales

### Auth

- `POST /auth/register`
  - Sin actor: crea solo `CUSTOMER` (bootstrap publico).
  - Con actor `ADMIN`/`MANAGER`: respeta reglas de creacion de roles.
- `POST /auth/confirm`
- `POST /auth/login`
- `POST /auth/logout`
- `PATCH /auth/user`
- `DELETE /auth/user`
- `GET /auth/users` (filtros opcionales: `role`, `branch`)
- `GET /auth/users/{id}`

Rutas protegidas usan JWT Authorizer de API Gateway (header `Authorization: Bearer <accessToken>`).

### Orders

- `POST /orders` crear orden
- `GET /orders/{id}` obtener por id
- `GET /orders?status=PENDING|COMPLETED|CANCELLED` listar con filtro opcional por estado
- `PATCH /orders/{id}` actualizar orden (incluye `status`)
- `DELETE /orders/{id}`

## Arquitectura

### Arquitectura AWS (runtime)

![Arquitectura Order API](docs/architecture-order-api.svg)

### Arquitectura DDD (bounded contexts)

![DDD Bounded Contexts - Auth y Ordering](docs/ddd-bounded-context-auth-ordering.svg)

Contextos activos:
- `Auth`: identidad/autenticacion/autorizacion por rol y branch, integrado con Cognito.
- `Ordering`: ciclo de vida de ordenes, reglas de visibilidad, persistencia y asignacion de empleado.

## Decisiones tecnicas tomadas

- Separacion por capas: handlers delgados, logica de negocio en `service/domain`, infraestructura detras de puertos.
- Validacion de entradas con `zod` en el borde HTTP.
- Repositorio DynamoDB desacoplado (`OrderPort`) para facilitar tests con mocks.
- Integracion SQS encapsulada (`EmployeeAssignmentPort`) para desacoplar asignacion de empleados.
- Configuracion estricta en `serverless.yml` para evitar despliegues con variables vacias criticas.

## Infraestructura como codigo y despliegue en AWS

La app esta preparada con Serverless Framework:
- Runtime: `nodejs20.x`
- Compute: AWS Lambda
- API: API Gateway HTTP API
- Seguridad API: JWT Authorizer de Cognito en rutas protegidas
- Persistencia: DynamoDB
- Mensajeria: SQS
- Observabilidad basica: logs estructurados + alarmas CloudWatch para errores/throttles criticos

Desplegar:

```bash
npx serverless deploy --stage dev
```

Ver configuracion resuelta antes de desplegar:

```bash
npx serverless print --stage dev
```

## Testing

- Unit tests de auth handlers con mocks.
- Unit tests de ordering service con mocks de repositorio y cola.
- E2E basico de flujo auth con repositorio mock.

Ejecutar:

```bash
npm test
```

## Seed de usuarios Cognito

Archivo de datos:
- `scripts/cognito-seed-users.json`
- Contiene:
  - 3 `ADMIN`
  - 6 `MANAGER` por sucursal
  - 6 `EMPLOYEE` por sucursal
  - 10 `CUSTOMER` por sucursal

Importador:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/import-cognito-users.ps1 -UserPoolId us-east-1_XRXEQsAQb
```

## Seed de empleados en cola SQS (para asignacion de ordenes)

La asignacion de empleados en `createOrder` consume mensajes con este formato JSON:

```json
{"employeeId":"emp-north-01","branch":"NORTH"}
```

Ejemplo en PowerShell:

```powershell
$Q="https://sqs.us-east-1.amazonaws.com/933713038012/order-employee-assignment-dev"

$body1='{"employeeId":"emp-north-01","branch":"NORTH"}'
$body2='{"employeeId":"emp-north-02","branch":"NORTH"}'

aws sqs send-message --queue-url $Q --message-body $body1
aws sqs send-message --queue-url $Q --message-body $body2
```

Verificar cantidad aproximada de mensajes:

```powershell
aws sqs get-queue-attributes --queue-url $Q --attribute-names ApproximateNumberOfMessages
```

Opcional: limpiar cola antes de sembrar (esperar 60s despues de purge):

```powershell
aws sqs purge-queue --queue-url $Q
Start-Sleep -Seconds 60
```

## Postman y ambientes de prueba

Archivos:
- `postman/order-api.postman_collection.json`
- `postman/order-api.local.postman_environment.json`
- `postman/order-api.aws-dev.postman_environment.json`

Nuevas requests auth:
- `Get Users`
- `Get User By Id`

Variables para filtros:
- `userRoleFilter` (`ADMIN | MANAGER | EMPLOYEE | CUSTOMER`)
- `userBranchFilter` (`ALL | NORTH | SOUTH | EAST | WEST | CENTRAL`)

### Prueba local con Postman (http://localhost:3000)

1. Importa:
- `postman/order-api.postman_collection.json`
- `postman/order-api.local.postman_environment.json`

2. Selecciona el ambiente `order-api-local`.

3. Ejecuta flujo sugerido:
- `Auth > Register (single)`
- `Auth > Confirm`
- `Auth > Login` (copia `accessToken` y `refreshToken` al environment)
- `Ordering > Create Order`
- `Ordering > Get Orders`

## Posibles mejoras futuras

- Agregar tests unitarios para handlers de `ordering` y auth `getUsers/getUserById`.
- Incorporar tracing distribuido (AWS X-Ray/OpenTelemetry) y dashboards CloudWatch.
- Sustituir scans de Dynamo por patrones de acceso con GSI cuando crezca volumen.
- Pipeline CI/CD con validaciones automaticas (`lint`, `test`, `serverless print`, seguridad).
