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

          # The story teller: TinyStories-Instruct-8M, packed to 10 MB for ui/story.js (docs/STORY.md).
          # Cached after the first build; a wrong hash makes the build print the right one.
          tsFetch = repo: file: hash: pkgs.fetchurl { url = "https://huggingface.co/roneneldan/${repo}/resolve/main/${file}"; sha256 = hash; };
          tsModel     = tsFetch "TinyStories-Instruct-8M" "pytorch_model.bin" "sha256-q8U1R6ZPNJDtgsyvZDVUnjzkYaK+o6K0OwCsCsRMglA=";
          tsConfig    = tsFetch "TinyStories-Instruct-8M" "config.json" "sha256-vctwDTdVxy+ATAXuT77C7IXuDwwbOMYnHiAA9rRZF4k=";
          tsTokenizer = tsFetch "TinyStories-1M" "tokenizer.json" "sha256-9u09MHAQwkTCKu/73gX0Gc8nfCPmTPmLZzysVEnP7/U=";
          storyModel = pkgs.stdenvNoCC.mkDerivation {
            name = "trmn-story";
            dontUnpack = true;
            nativeBuildInputs = [ (pkgs.python3.withPackages (ps: with ps; [ torch numpy ])) ];
            buildPhase = ''
              mkdir -p m $out; cp ${tsModel} m/pytorch_model.bin; cp ${tsConfig} m/config.json
              python3 ${./scripts/pack-story.py} m ${tsTokenizer} ${./scripts/story-vocab.txt} $out/story.bin
            '';
            dontInstall = true;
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
              mkdir -p $out/model
              cp $src/index.html          $out/
              cp $src/life.js             $out/
              cp $src/schedule.js         $out/
              cp $src/locations.js        $out/
              cp $src/schedule-debug.mjs  $out/
              cp $src/stats.mjs           $out/
              cp $src/chronicle.js        $out/
              cp $src/adventures.js       $out/
              cp $src/world.js $src/food.js $src/belongings.js $src/names.js $src/names-data.js $src/friends.js $src/seasons.js $out/
              cp -r $src/render $src/ui $src/vendor $out/
              cp -r assets $out/assets
              cp ${storyModel}/story.bin $out/model/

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
