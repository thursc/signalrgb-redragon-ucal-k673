[English](README.md) | Português (Brasil)

# Plugin SignalRGB — Redragon Ucal K673RGB-M

<p align="center">
  <img src="Redragon_Ucal_K673.png" alt="Redragon Ucal K673RGB-M" width="480">
</p>

<p align="center">
  <a href="https://signalrgb.com"><img src="https://img.shields.io/badge/SignalRGB-Plugin-2563EB" alt="Plugin SignalRGB"></a>
  <a href="#compatibilidade-de-hardware"><img src="https://img.shields.io/badge/Layout-ABNT2%20Verificado-16A34A" alt="Layout ABNT2 Verificado"></a>
  <a href="https://github.com/thursc/signalrgb-redragon-ucal-k673/actions/workflows/test.yml"><img src="https://github.com/thursc/signalrgb-redragon-ucal-k673/actions/workflows/test.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licen%C3%A7a-MIT-4B5563" alt="Licença MIT"></a>
</p>

Plugin controlador independente para o **Redragon Ucal K673RGB-M** (teclado gamer magnético 75% Hall Effect com polling rate de 8000 Hz) no **SignalRGB**.

## Compatibilidade de Hardware

> **Aviso de Compatibilidade:** Este plugin suporta **apenas** o **Redragon Ucal K673RGB-M** cabeado (UltraMag 8K Hall Effect, USB `0x2E3C:0xC365`); variantes mecânicas/sem fio (como **Ucal Pro / `K673-RGB-PRO`** ou **Ucal Max**) usam outro hardware e não são suportadas. Os testes e a verificação em hardware físico foram realizados exclusivamente na edição **ABNT2 brasileira** (82 teclas físicas). O layout **US ANSI (81 teclas)** está implementado via opção `Keyboard Layout`, mas ainda não foi verificado em hardware ANSI físico. Relatos e pull requests de usuários com teclado ANSI são bem-vindos.

Mapeamento individual verificado para as teclas exclusivas do padrão ABNT2:
- `Ç` — LED 77
- `` ´ ` `` — LED 55
- `~ ^` — LED 78
- `] }` — LED 79
- ISO `\ |` — LED 89
- `/?` dedicada — LED 100

## Instalação

### Opção 1: Instalação Automática via SignalRGB Addons (Recomendado)

1. Abra o SignalRGB e acesse **Settings → Addons**.
2. Adicione a URL do repositório:
   ```text
   https://github.com/thursc/signalrgb-redragon-ucal-k673
   ```
   (branch: `main`).
3. Ative o addon e reinicie o SignalRGB ou acesse **Devices → Reload Plugins**.
4. O teclado aparecerá em **Devices** como **Redragon Ucal K673**.

> **Observação:** Não mantenha uma cópia manual duplicada de `Redragon_Ucal_K673_Controller.js` em `WhirlwindFX\Plugins\` ao usar Addons — arquivos manuais sobrescrevem Addons.

### Opção 2: Instalação Manual

1. Baixe [`Redragon_Ucal_K673_Controller.js`](https://github.com/thursc/signalrgb-redragon-ucal-k673/releases/latest/download/Redragon_Ucal_K673_Controller.js) diretamente (ou escolha uma versão na página de [Releases](https://github.com/thursc/signalrgb-redragon-ucal-k673/releases)).
2. Copie `Redragon_Ucal_K673_Controller.js` para a pasta de plugins de usuário do SignalRGB:
   ```text
   %USERPROFILE%\Documents\WhirlwindFX\Plugins\
   ```
   > **Observação:** Se o Windows OneDrive redirecionar sua pasta `Documents`, o caminho ativo pode ser `%USERPROFILE%\OneDrive\Documents\WhirlwindFX\Plugins\`. Crie a pasta `Plugins` caso ela ainda não exista.
3. Reinicie o SignalRGB ou acesse **Devices → Reload Plugins**.
4. O teclado aparecerá em **Devices** como **Redragon Ucal K673**.

## Configuração

O plugin expõe os seguintes parâmetros de dispositivo no SignalRGB (os nomes e valores abaixo correspondem exatamente à interface do plugin):

| Parâmetro | Valores / Tipo | Padrão | Descrição |
| :--- | :--- | :--- | :--- |
| `Keyboard Layout` | `ABNT2 (Brazil - 82 keys)`, `ANSI (US - 81 keys)` | `ABNT2 (Brazil - 82 keys)` | Seleciona o mapeamento físico de teclas e LEDs (`ABNT2` verificado em hardware; `ANSI` sem verificação física). |
| `Lighting Mode` | `Canvas`, `Forced` | `Canvas` | `Canvas` envia cores em tempo real do efeito do SignalRGB; `Forced` aplica uma cor estática. |
| `Forced Color` | Cor (`#rrggbb`) | `#ff0000` | Cor estática usada quando `Lighting Mode` está em `Forced`. |
| `Shutdown Mode` | `Restore Hardware Lighting`, `Shutdown Color` | `Restore Hardware Lighting` | Comportamento ao fechar o SignalRGB: restaura a iluminação interna do teclado ou mantém `Shutdown Color`. Ao suspender/hibernar o sistema, os LEDs são apagados (`#000000`) sem reativar a iluminação interna. |
| `Shutdown Color` | Cor (`#rrggbb`) | `#000000` | Cor estática mantida ao fechar o SignalRGB no modo `Shutdown Color`. |

## Especificações Técnicas

| Propriedade | Valor |
| :--- | :--- |
| Vendor ID (VID) | `0x2E3C` |
| Product ID (PID) | `0xC365` |
| USB Product String | `K673RGB-M` |
| Firmware Revision | `0x0200` |
| Grade do Canvas | `16 × 6` |
| Endpoint de Iluminação | HID Interface 2 (`MI_02`), Usage Page `0xFF1B`, Usage `0x0091` (relatórios HID de 64 bytes) |
| Formato de Transmissão | 7 pacotes por quadro (buffer esparso de 126 LEDs = 378 bytes; 54 bytes RGB + cabeçalho de 6 bytes por pacote, preenchido com zeros até 64 bytes) |

### Isolamento de Entrada

Os comandos de iluminação trafegam exclusivamente pela HID Interface 2 (`MI_02`). O envio de teclas, a leitura analógica dos sensores Hall Effect, o Rapid Trigger e o polling rate de 8000 Hz permanecem intactos na Interface 0 (`MI_00`). O plugin não grava na memória flash interna do teclado nem altera pontos de atuação ou calibração.

## Solução de Problemas e Conflitos

- **Conflito com o software oficial da Redragon:** O plugin declara `Redragon K673RGB-M PT.exe` via `ConflictingProcesses()` do SignalRGB, exibindo aviso quando o utilitário oficial está aberto. Feche o `Redragon K673RGB-M PT.exe` (ou qualquer outro utilitário oficial da Redragon, caso a edição internacional use outro nome de `.exe`) na bandeja do sistema do Windows para evitar acessos simultâneos à HID Interface 2 (`MI_02`), piscadas ou perda de quadros.
- **Teclado não detectado:** Confirme que o addon está ativado em **Settings → Addons** (ou, na instalação manual, que `Redragon_Ucal_K673_Controller.js` está diretamente dentro da pasta `WhirlwindFX\Plugins\` ativa, verificando redirecionamento do OneDrive se aplicável), reinicie o SignalRGB e consulte o console de dispositivo do SignalRGB para mensagens da Interface 2 (`MI_02`).

## Desenvolvimento e Testes

Requer **Node.js 20.19+ / 22.7+**. Execute a suíte local de testes (ciclo de vida simulado do SignalRGB, empacotamento HID, modos de desligamento e validação dos layouts ABNT2/ANSI):

```bash
node tests/test_k673_plugin.cjs
```

## Licença e Aviso Legal

Distribuído sob a [Licença MIT](LICENSE) — Copyright (c) 2026 thursc.

Este é um projeto comunitário independente, sem afiliação, patrocínio ou endosso da Redragon ou da WhirlwindFX / SignalRGB. Todos os nomes de produtos e marcas registradas pertencem aos seus respectivos proprietários.
