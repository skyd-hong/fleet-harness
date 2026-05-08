# @sbluemin/fleet-core

`@sbluemin/fleet-core` is the Pi-agnostic product core for Fleet: agent runtime contracts, tool registry contracts, MCP registry surface, job services, prompt assets, and adapter-facing types. Pi runtime integration belongs in `@sbluemin/fleet-harness-extension`.

## Runtime Flags & Configuration

Fleet behavior can be controlled via environment variables or runtime configuration passed to `createFleetCoreRuntime`.

### Environment Variables
- `FLEET_SELF_IMPROVEMENT_CAPTURE`: Set to `1` to enable the **Self-Improvement Capture** Standing Order in sessions started with that environment.

### Boot Options
- `selfImprovementCapture` (boolean): Enables automatic Self-Improvement Capture Standing Order injection for the runtime. In the standard harness, this follows `PI_EXPERIMENTAL=1`.
