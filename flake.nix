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
      packages = forEachSystem (pkgs: {
        default = pkgs.stdenvNoCC.mkDerivation {
          name = "trmn";
          src = ./.;
          dontBuild = true;
          installPhase = ''
            mkdir -p $out
            cp $src/index.html $out/
          '';
        };
      });

      devShells = forEachSystem (pkgs: {
        default = pkgs.mkShell {
          buildInputs = with pkgs; [ nixpkgs-fmt ];
          shellHook = ''
            echo "trmn dev shell"
            echo "Build: nix build"
            echo "Serve: nix run"
          '';
        };
      });

      apps = forEachSystem (pkgs: {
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
