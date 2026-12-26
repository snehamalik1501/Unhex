# References and credits

| Reference | How it was used |
|---|---|
| [ts-morph 27.0.2](https://github.com/dsherret/ts-morph) | Resolves symbols and performs in-memory edits. Replacement rules are local. |
| [Knip 5.70.2](https://github.com/webpro-nl/knip) | Independent unused-package comparison. Unhex flags scripts for review. |
| [dependency-cruiser 16.10.4](https://github.com/sverweij/dependency-cruiser) | Independent graph comparison. Reverse search and Tarjan analysis are implemented separately. |
| [React 19.2.0](https://github.com/facebook/react) and [React Flow 12.9.3](https://github.com/xyflow/xyflow) | Offline viewer and graph interactions. |
| [esbuild 0.25.12](https://github.com/evanw/esbuild) | Production bundle and whole-storefront measurements. |
| [Bubblewrap 0.6.1](https://github.com/containers/bubblewrap) | Linux namespaces for the trusted fixture. |
| [jscodeshift](https://github.com/facebook/jscodeshift) | Workplan reference for before-and-after transformation tests. No code imported. |

The workplan also names BlastRadius and Cascade without repository URLs. No reviewed revisions or code reuse are claimed for those names. See [benchmark references](benchmark/README.md) for exact GitHub Actions commits and evaluation scope. External project sources were temporary static inputs. Tool versions are recorded in the npm lockfiles. The viewer includes license notices.
