{
  description = "trmn — a Truman Show static site";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      supportedSystems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forEachSystem = f: nixpkgs.lib.genAttrs supportedSystems (system:
        let pkgs = nixpkgs.legacyPackages.${system}; in f pkgs
      );
    in {
      packages = forEachSystem (pkgs:
        let
          lib = pkgs.lib;

          # ---------------------------------------------------------------------------
          # TinyStories-8M model files from HuggingFace
          # First run: `nix build --keep-going` fails and prints the real hashes.
          # Paste each "got: sha256-..." value below, then rebuild.
          # ---------------------------------------------------------------------------
          tsBase = "https://huggingface.co/roneneldan/TinyStories-1M/resolve/main";
          tsFetch = file: hash: pkgs.fetchurl { url = "${tsBase}/${file}"; sha256 = hash; };

          tsModelBin        = tsFetch "pytorch_model.bin"       "sha256-B/lgnqiCuBY/87I9QOK4LLcV1AljG+sVyEsWTzh32uc=";
          tsConfig          = tsFetch "config.json"            "sha256-/3TDDV67WrHaDy6kea33GXxQS0K1UiqFjDNKuR7UlYw=";
          tsTokenizer       = tsFetch "tokenizer.json"         "sha256-9u09MHAQwkTCKu/73gX0Gc8nfCPmTPmLZzysVEnP7/U=";
          tsTokenizerConfig = tsFetch "tokenizer_config.json"  "sha256-PXbaD9N0k/v80/D6l1d1PTH5Lhd569kTCAm0VUamAmE=";
          tsSpecialTokens   = tsFetch "special_tokens_map.json" "sha256-mEEhN65Dx3+K9S61GxnDU20yQstVM5Fn2EEAX6lKI7c=";

          # ---------------------------------------------------------------------------
          # Convert PyTorch weights → ONNX → INT8 quantised
          # Cached after first successful build; only re-runs if hashes change.
          # ---------------------------------------------------------------------------
          tinyStoriesOnnx = pkgs.stdenvNoCC.mkDerivation {
            name = "tinystories-1m-onnx-int8";
            dontUnpack = true;

            # optimum 2.x in nixpkgs lacks exporters/onnx; use torch.onnx.export directly
            nativeBuildInputs = [
              (pkgs.python3.withPackages (ps: with ps; [
                transformers
                onnxruntime
                onnxscript
                torch
              ]))
            ];

            buildPhase = ''
              mkdir -p model onnx_fp32 onnx_int8

              cp ${tsModelBin}        model/pytorch_model.bin
              cp ${tsConfig}          model/config.json
              cp ${tsTokenizer}       model/tokenizer.json
              cp ${tsTokenizerConfig} model/tokenizer_config.json
              cp ${tsSpecialTokens}   model/special_tokens_map.json

              python3 - << 'PYEOF'
import torch, os
from transformers import GPTNeoForCausalLM

os.makedirs('./onnx_fp32', exist_ok=True)
os.makedirs('./onnx_int8', exist_ok=True)

model = GPTNeoForCausalLM.from_pretrained('./model')
model.eval()

# transformers 5.x masking_utils.create_causal_mask uses DynamicCache / sdpa_mask
# internals that are incompatible with TorchScript tracing. GPT-Neo's self-attention
# already handles causal + window masking via self.bias; create_causal_mask is only
# needed for padding tokens. For our fixed-vocabulary export (no padding) it's safe
# to return None, letting each layer skip the additive-bias path entirely.
import transformers.models.gpt_neo.modeling_gpt_neo as _gpt_neo_mod
_gpt_neo_mod.create_causal_mask = lambda **kwargs: None

# Wrapper exposes only (input_ids, attention_mask) → logits; no cache plumbing.
class ModelForExport(torch.nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m
    def forward(self, input_ids, attention_mask):
        return self.m(
            input_ids=input_ids,
            attention_mask=attention_mask,
            use_cache=False,
            past_key_values=None,
        ).logits

wrapped = ModelForExport(model)
wrapped.eval()

dummy_ids  = torch.zeros((1, 8), dtype=torch.long)
dummy_mask = torch.ones( (1, 8), dtype=torch.long)

with torch.no_grad():
    torch.onnx.export(
        wrapped,
        args=(dummy_ids, dummy_mask),
        f='./onnx_fp32/model.onnx',
        input_names=['input_ids', 'attention_mask'],
        output_names=['logits'],
        dynamic_axes={
            'input_ids':      {0: 'batch', 1: 'seq'},
            'attention_mask': {0: 'batch', 1: 'seq'},
            'logits':         {0: 'batch', 1: 'seq'},
        },
        opset_version=14,
        do_constant_folding=True,
        dynamo=False,
    )

mb = os.path.getsize('./onnx_fp32/model.onnx') / 1024 / 1024
print(f"FP32 ONNX: {mb:.1f} MB")

from onnxruntime.quantization import quantize_dynamic, QuantType
quantize_dynamic(
    './onnx_fp32/model.onnx',
    './onnx_int8/model.onnx',
    weight_type=QuantType.QInt8,
)
mb = os.path.getsize('./onnx_int8/model.onnx') / 1024 / 1024
print(f"INT8 ONNX: {mb:.1f} MB")
PYEOF
            '';

            installPhase = ''
              mkdir -p $out/onnx

              cp ${tsConfig}          $out/config.json
              cp ${tsTokenizer}       $out/tokenizer.json
              cp ${tsTokenizerConfig} $out/tokenizer_config.json
              cp ${tsSpecialTokens}   $out/special_tokens_map.json

              cp ./onnx_int8/*.onnx $out/onnx/

              echo "=== model bundle ==="
              find $out -type f | while read f; do
                echo "  $f  ($(du -sh "$f" | cut -f1))"
              done
            '';
          };

        in {
          default = pkgs.stdenvNoCC.mkDerivation {
            name = "trmn";
            src = ./.;
            nativeBuildInputs = [ pkgs.nodejs pkgs.blender ];
            buildPhase = ''
              # Export every .blend in assets/scenes/** to GLB via Blender headless.
              mkdir -p glb_tmp
              if [ -d assets/scenes ]; then
                find assets/scenes -name "*.blend" | while read blend; do
                  relpath="''${blend#assets/scenes/}"
                  locid="''${relpath%.blend}"
                  outfile="glb_tmp/$locid.glb"
                  mkdir -p "$(dirname "$outfile")"
                  blender --background "$blend" --python scripts/export-glb.py -- "$outfile"
                done
              fi

              # Validate + pack all GLBs into scenes.pack (warn on missing by default).
              node scripts/pack-scenes.mjs glb_tmp assets/scenes/scenes.pack

              mkdir -p assets/objects
              node scripts/gen-book.mjs assets/objects/book.glb
            '';
            installPhase = ''
              mkdir -p $out/model/TinyStories-1M
              cp $src/index.html          $out/
              cp $src/life.js             $out/
              cp $src/schedule.js         $out/
              cp $src/locations.js        $out/
              cp $src/schedule-debug.mjs  $out/
              cp $src/stats.mjs           $out/
              cp $src/chronicle.js        $out/
              cp $src/world.js $src/food.js $src/belongings.js $src/names.js $src/names-data.js $src/friends.js $src/seasons.js $out/
              cp -r $src/render $src/ui $src/vendor $out/
              cp -r assets $out/assets
              cp -r ${tinyStoriesOnnx}/* $out/model/TinyStories-1M/

              # Hard budget: the whole site stays under 50 MB, and the host refuses any file over 25 MiB.
              size=$(du -sb --apparent-size $out | cut -f1)
              echo "site size: $size bytes"
              if [ "$size" -gt 50000000 ]; then echo "over the 50 MB budget" >&2; exit 1; fi
              big=$(find $out -type f -size +26214400c)
              if [ -n "$big" ]; then echo "over 25 MiB per file: $big" >&2; exit 1; fi
            '';
          };
        }
      );

      devShells = forEachSystem (pkgs:
        let
          makeTemplates = pkgs.writeShellApplication {
            name = "make-templates";
            runtimeInputs = [ pkgs.blender ];
            text = ''
              blender --background --python scripts/make-templates.py
            '';
          };
        in {
        default = pkgs.mkShell {
          buildInputs = with pkgs; [ nixpkgs-fmt nodejs blender makeTemplates ];
          shellHook = ''
            echo "trmn dev shell"
            echo "Build:          nix build"
            echo "Serve:          nix run"
            echo "Make templates: make-templates"
          '';
        };
      });

      apps = forEachSystem (pkgs: {
        stats =
          let
            statsApp = pkgs.writeShellApplication {
              name = "trmn-stats";
              runtimeInputs = [ pkgs.nodejs ];
              text = ''
                node ${self.packages.${pkgs.system}.default}/stats.mjs "$@"
              '';
            };
          in
          { type = "app"; program = "${statsApp}/bin/trmn-stats"; };

        schedule =
          let
            scheduleApp = pkgs.writeShellApplication {
              name = "trmn-schedule";
              runtimeInputs = [ pkgs.nodejs ];
              text = ''
                node ${self.packages.${pkgs.system}.default}/schedule-debug.mjs "$@"
              '';
            };
          in
          { type = "app"; program = "${scheduleApp}/bin/trmn-schedule"; };

        default =
          let
            caddyfile = pkgs.writeText "Caddyfile" ''
              {
                auto_https off
              }
              :8080 {
                root * ${self.packages.${pkgs.system}.default}
                file_server
              }
            '';
            serveApp = pkgs.writeShellApplication {
              name = "serve-trmn";
              runtimeInputs = [ pkgs.caddy ];
              text = ''
                echo "trmn → http://localhost:8080"
                caddy run --config ${caddyfile} --adapter caddyfile
              '';
            };
          in
          {
            type = "app";
            program = "${serveApp}/bin/serve-trmn";
          };
      });
    };
}
