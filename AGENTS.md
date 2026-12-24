# Diretrizes para agentes e mantenedores

## Missão

Manter o PDF Íntegro simples, funcional, inteligente, offline e focado na fidelidade dos documentos. Leia o [README](README.md) e a [Política de integridade](docs/INTEGRIDADE.md) antes de modificar o motor.

## Regras não negociáveis

- Não rasterizar, recomprimir, redimensionar, editar ou sobrescrever PDFs de origem.
- Não acrescentar servidor, CDN, telemetria ou recurso que transmita PDFs, nomes, dados ou conteúdo pela rede.
- Não afirmar preservação absoluta de assinatura digital, metadados, formulários, acessibilidade ou PDF/A.
- Preservar a ordem escolhida e validar a saída antes do download. Não ignorar falhas ou arquivos inválidos.
- Manter a alternativa autocontida em HTML único funcionando sem instalação.
- Não incluir no Git arquivos de trabalho reais, dados pessoais, documentos administrativos, credenciais ou PDFs de usuários. Fixtures devem ser sintéticas e reproduzíveis.
- Não alterar o motor de PDF ou suas opções de gravação sem verificar os efeitos sobre os fluxos, a geometria e os recursos.
- Não escolher uma licença para o código próprio sem autorização do mantenedor; preservar os avisos de terceiros.

## Fluxo de trabalho

1. Trabalhe em `src/`. `index.html` é gerado; não o edite diretamente.
2. Mantenha o JavaScript sem frameworks e a interface em português do Brasil.
3. Execute os testes e acrescente casos sintéticos para corrigir regressões.
4. Gere o HTML com `node scripts/build.cjs`.
5. Confira o build com `node scripts/build.cjs --check` e rode `node --test tests/core.test.cjs`.
6. Valide manualmente a interface quando disponível e não declare um teste que não foi executado.
7. Atualize o README, documentos de integridade e CHANGELOG quando necessário.
8. Não habilite publicação nem altere configurações externas sem solicitação do mantenedor.

Priorize alterações pequenas, verificáveis e compatíveis com o uso local. Em decisões que afetem fidelidade ou custódia documental, prefira interromper com aviso a gerar silenciosamente um PDF divergente.
