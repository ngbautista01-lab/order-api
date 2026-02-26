# order-api

API Serverless para auth con Amazon Cognito.

## Variables de entorno

Nunca subas secretos reales al repositorio. Usa `.env` local o SSM en AWS.

Ejemplo local (ver `.env.example`):

```env
AWS_REGION=us-east-1
COGNITO_CLIENT_ID=tu_client_id
```

## Deploy

```bash
serverless deploy --stage dev
```

`serverless.yml` esta configurado para:
- Leer `COGNITO_CLIENT_ID` de `env` si existe.
- Si no existe, usar SSM: `/order-api/<stage>/cognito-client-id`.

## Crear parametro SSM

```bash
aws ssm put-parameter \
  --name "/order-api/dev/cognito-client-id" \
  --type "SecureString" \
  --value "TU_CLIENT_ID" \
  --overwrite
```

## Endpoints

- `POST /auth/register`
- `POST /auth/login`
