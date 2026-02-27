# Modulo de Ordering

Este modulo gestiona el ciclo de vida de ordenes: creacion, consulta, actualizacion, eliminacion y cancelacion automatica por expiracion.

## Estructura

- `handlers.ts`: adaptador HTTP (API Gateway/Lambda), validacion y mapeo de actor/scope.
- `schema.ts`: validaciones de entrada con `zod`.
- `application/service.ts`: casos de uso y reglas de aplicacion.
- `domain/order.types.ts`: tipos de dominio (`Order`, `OrderStatus`, `OrderBranch`).
- `domain/order.rules.ts`: reglas de expiracion y visibilidad.
- `infrastructure/order.repo.ts`: repositorio DynamoDB.
- `infrastructure/sqs-employee-assignment.ts`: asignacion de empleado via SQS.
- `ports/*.ts`: contratos (`OrderPort`, `EmployeeAssignmentPort`).

## Endpoints expuestos

Configurados en `serverless.yml`:

- `POST /orders` -> `createOrder`
- `GET /orders` -> `getOrders`
- `GET /orders/{id}` -> `getOrderById`
- `PATCH /orders/{id}` -> `updateOrder`
- `DELETE /orders/{id}` -> `deleteOrder`

## Variables de entorno requeridas

- `AWS_REGION`: region AWS para clientes SDK.
- `ORDERS_TABLE`: tabla DynamoDB de ordenes.
- `ORDER_EMPLOYEE_QUEUE_URL`: URL de cola SQS para asignacion de empleados.
- `ORDER_PENDING_MAX_DAYS`: dias maximos para que una orden `PENDING` expire (default: `120`).

## Modelo de orden (resumen)

Campos principales:

- `id: string`
- `customerId: string`
- `customerName: string`
- `items: { productId, quantity, price }[]`
- `totalAmount: number`
- `status: PENDING | COMPLETED | CANCELLED`
- `employeeBranch: ALL | NORTH | SOUTH | EAST | WEST | CENTRAL`
- `assignedEmployeeId?: string`
- `createdAt: ISO string`
- `updatedAt?: ISO string`

Nota: el nombre `employeeBranch` esta escrito asi en todo el modulo/DTOs por compatibilidad actual.

## Reglas de negocio implementadas

### 1) Creacion de orden

- Siempre calcula `totalAmount` como suma de `quantity * price`.
- Estado inicial: `PENDING`.
- Si el actor es `CUSTOMER`:
  - Intenta asignar empleado desde SQS (`assignFromQueue`).
  - Si falla, usa fallback:
    - `assignedEmployeeId = EMPLOYEE_UNASSIGNED`
    - `employeeBranch = dto.employeeBranch ?? ALL`
- Si el actor es `ADMIN`/`MANAGER`:
  - Intenta asignar empleado desde SQS (`assignFromQueue`).
  - Si falla:
    - usa `assignedEmployeeId` enviado si existe, en caso contrario `EMPLOYEE_UNASSIGNED`
    - branch final: `dto.employeeBranch ?? actor.branch ?? ALL`
- Si el actor es `EMPLOYEE`:
  - Fuerza `assignedEmployeeId = actor.userid`
  - Fuerza `employeeBranch = actor.branch`

### 2) Visibilidad por rol (scope)

El handler resuelve scope por rol:

- `ADMIN` -> `GLOBAL`
- `MANAGER` -> `BRANCH`
- `EMPLOYEE` -> `ASSIGNED` (sus ordenes asignadas)
- `CUSTOMER` -> `PERSONAL` (sus propias ordenes)

El servicio valida `allowedRoles` y en `getOrderById` aplica restricciones:

- `BRANCH`: la orden debe pertenecer al branch del actor (excepto `ALL`).
- `ASSIGNED`: `assignedEmployeeId` debe coincidir con actor/scope.
- `PERSONAL`: `customerId` debe coincidir con actor/scope.

### 3) Auto-cancelacion por expiracion

Regla en dominio:

- Si `status === PENDING` y la antiguedad en dias supera `ORDER_PENDING_MAX_DAYS`, entonces cambia a `CANCELLED`.

Se aplica en:

- `getOrderById`: al consultar una orden puntual.
- Proceso masivo: `cancelExpiredPendingOrders(now?)` en `OrderService`/`OrderPort`.

### 4) Cancelacion masiva de expiradas (pensado para job)

Metodo disponible:

- `OrderService.cancelExpiredPendingOrders(now?)`

Comportamiento:

- Escanea ordenes `PENDING` en DynamoDB.
- Evalua expiracion con regla de dominio.
- Actualiza a `CANCELLED` con condicion atomica (`status` sigue en `PENDING`).
- Retorna:
  - `scanned`: cuantas `PENDING` evaluo.
  - `cancelled`: cuantas cancelo.

Esto permite implementar despues una Lambda programada (cron) sin cambiar logica de negocio.

## Validaciones de entrada (schema)

- `createOrder`:
  - `customerId`, `customerName` requeridos.
  - `items` obligatorio, minimo 1 item.
  - Cada item con `quantity` entero positivo y `price` positivo.
- `getOrders`:
  - filtros opcionales por `status`, `employeeBranch`, `customerId`, `employeeId`.
- `updateOrder`:
  - permite actualizar `customerName`, `items`, `employeeBranch`, `assignedEmployeeId`, `status`.
  - exige al menos un campo.
- `orderIdParamSchema`:
  - `id` requerido.

## Dependencias externas del modulo

- DynamoDB (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`)
- SQS (`@aws-sdk/client-sqs`)
- Zod para validacion
- `shared/db/dynamo.ts` para cliente Dynamo compartido

## Consideraciones para futuro job

Para el job de expiracion, crear un handler dedicado (por ejemplo `cancelExpiredOrders`) que:

1. Instancie `OrderService`.
2. Llame `service.cancelExpiredPendingOrders()`.
3. Registre metrica con `scanned` y `cancelled`.
4. Se configure en `serverless.yml` con evento `schedule`.

