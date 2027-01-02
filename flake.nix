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
            dontBuild = true;
            installPhase = ''
              mkdir -p $out/model
              cp $src/index.html          $out/
              cp $src/life.js             $out/
              cp $src/schedule.js         $out/
              cp $src/locations.js        $out/
              cp $src/schedule-debug.mjs  $out/
              cp $src/stats.mjs           $out/
              cp $src/chronicle.js        $out/
              cp $src/adventures.js $src/stories.js $out/
              cp $src/world.js $src/food.js $src/belongings.js $src/names.js $src/names-data.js $src/friends.js $src/seasons.js $out/
              cp -r $src/render $src/ui $src/vendor $out/
              cp -r $src/assets $out/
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

      devShells = forEachSystem (pkgs: {
        default = pkgs.mkShell {
          buildInputs = with pkgs; [ nixpkgs-fmt nodejs ];
          shellHook = ''
            echo "trmn dev shell"
            echo "Build:       nix build"
            echo "Serve:       nix run"
            echo "On a phone:  nix run .#phone"
            echo "All checks:  nix run .#check"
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

        # Every check, one after another or side by side: nix run .#check [-- town faces --jobs 2]
        check =
          let
            checkApp = pkgs.writeShellApplication {
              name = "trmn-check";
              runtimeInputs = [ pkgs.nodejs ];
              text = ''
                TRMN_MODEL=${self.packages.${pkgs.system}.default}/model/story.bin node ${./.}/scripts/check.mjs "$@"
              '';
            };
          in
          { type = "app"; program = "${checkApp}/bin/trmn-check"; };

        # The site on a phone: a temporary HTTPS address and its QR code. Ctrl-C closes it.
        #   nix run .#phone            the built site
        #   nix run .#phone -- .       this folder, as it is now: save, reload on the phone
        phone =
          let
            phoneApp = pkgs.writeShellApplication {
              name = "trmn-phone";
              runtimeInputs = [ pkgs.caddy pkgs.cloudflared pkgs.qrencode pkgs.coreutils pkgs.gnugrep ];
              text = ''
                site=${self.packages.${pkgs.system}.default}
                export TRMN_SITE="''${1:-$site}" TRMN_MODEL="$site"
                ${builtins.readFile ./scripts/phone.sh}
              '';
            };
          in
          { type = "app"; program = "${phoneApp}/bin/trmn-phone"; };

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
