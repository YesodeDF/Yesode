# Vínculos administrativos do piloto

Defina `CONSOLE_ADMIN_BINDINGS_JSON` somente no servidor do Console por ambiente. Exemplo fictício:

```json
[{"issuer":"https://admin-id.yesode.com","subject":"SUB_CONFIRMADO_PELO_OPERADOR","adminId":71}]
```

Confirme issuer e subject no Identity e o ID ativo no Console antes de cadastrar. Não vincule por e-mail. O mapeamento é um para um. Ausência, colisão ou formato inválido bloqueiam acesso administrativo OIDC. O modo legado não usa esta configuração.

Antes de ativar, reconstrua os bundles com o build do Console, invalide sessões do piloto anteriores e teste dois operadores distintos, uma conta desativada e uma sem vínculo. Não habilite OIDC sem validar o caminho obrigatório pelo Gateway e a autorização por operação. Remover um vínculo requer reaplicar a configuração, invalidar sessões e conferir o bloqueio.
