# Visão do negócio | Service as a Software

**Nosso objetivo é vender serviços operacionais com resultados verificáveis.** Queremos que o dono de uma cafeteria possa delegar uma responsabilidade, definir limites e receber a prestação de contas do trabalho concluído. O software executa a rotina, acompanha o que ficou pendente e envolve pessoas quando a situação exige julgamento ou autorização.

O Buzz Café é nosso primeiro cliente e o lugar onde validamos cada serviço antes de oferecê-lo a outros estabelecimentos de alimentação. Queremos começar pelo abastecimento e, conforme os resultados, assumir também a conferência de recebimentos financeiros, o atendimento e as vendas, a operação de delivery e a melhoria da rentabilidade.

## Como os três produtos trabalham juntos

| Produto | Responsabilidade no serviço |
| --- | --- |
| Buzz Landing (`buzz-cafe-landing`) | Ajuda o consumidor a encontrar a loja e chegar ao canal certo. Distingue interesse de compra confirmada. |
| Buzz PDV (`buzz-pdv`) | Registra vendas próprias, pagamentos, estoque e reposição por loja. Permite reconstruir o que foi vendido, consumido e recebido. |
| Buzz Orders (`buzz-cafe-order-management`) | Acompanha pedidos de marketplaces e o desfecho informado pelo parceiro. Comunica ao PDV os eventos que afetam o estoque. |

## Primeiro serviço a validar

**Acompanhar uma compra aprovada até a conferência da entrega.** Se a loja pedir 12 caixas e receber 8, o serviço deve manter as 4 restantes sob acompanhamento, com responsável, prazo e próxima ação, mesmo que o pedido original seja encerrado. A loja confere a entrega física. O gestor decide sobre gasto adicional ou dispensa do saldo. Uma dispensa documentada encerra a pendência sem contar como entrega integral.

A hipótese é que o gestor gaste menos tempo cobrando fornecedores e procurando informações. Vamos comparar minutos administrativos por pedido, entregas completas no prazo, faltas e desperdício. Também mediremos o trabalho humano e o custo por caso para saber se conseguimos prestar o serviço com margem positiva.

## Como decidir quando houver dúvida

1. Identifique o trabalho que a loja quer delegar. Quem ainda precisará agir depois da mudança?
2. Defina o resultado, a fonte que o comprova e quem acompanha uma falha até a resolução.
3. Entre alternativas que respeitem o escopo e as autorizações, escolha a que mais reduz trabalho e risco para a loja, com qualidade verificável. Preserve a agilidade de quem atende no balcão.
4. Se faltar evidência, mantenha a incerteza visível e verifique o que aconteceu antes de repetir uma ação. Se faltar autorização, encaminhe a decisão ao responsável.

Esta visão define a direção do negócio. [STRATEGY.md](STRATEGY.md) delimita o papel deste produto. A visão por si só não concede permissões, amplia o escopo da tarefa ou comprova que um serviço já está em operação.

## O papel da Buzz Landing

Ajude o consumidor a concluir o próximo passo mesmo quando a medição falhar. Preserve os destinos publicados e o contexto da campanha. O canal que recebe o pedido confirma disponibilidade, preço e venda. O acompanhamento de compras com fornecedores pertence à operação da loja.

**Exemplo de decisão.** Se uma campanha abrir o WhatsApp com itens preenchidos, registre o [clique no canal](docs/analytics.md). Só atribua uma venda à campanha quando o canal de destino confirmar a compra e for possível vinculá-la àquela visita. Sem essa evidência, reporte apenas o interesse observado.
