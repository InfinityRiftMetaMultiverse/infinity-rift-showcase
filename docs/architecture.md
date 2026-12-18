# Architecture

## Interactive rendering

[Explore the WebGL implementation, source map and browser checks for Downtown Dubai and Rift Run.](webgl.md)

Rift Run separates the fixed-step integrator in `src/rift/engine.js` from procedural geometry, sound, camera and HUD. A controller supplies a target or steering vector. The same course and collision model serve the guided, keyboard and touch modes. The fixed 120 Hz test loop makes outcomes reproducible across display refresh rates.

Connector Studio turns constrained inputs into a geometric model, checks layout constraints and exports parameters, a drawing or an OpenSCAD file. The Python checker independently verifies dimensions. Electrical and manufacturing review remain separate.

The Dubai viewer combines building footprints and estimated heights with dated rental examples. Skyline Courier uses its own canyon, autopilot and postprocessing stack. The studio sculpture uses a swept curve with multiple reflective bands, visible-only rendering and reduced-motion support.

## Operational tools

CoolFlow uses a deterministic dispatch state machine. One technician slot cannot be confirmed twice. The quote example computes a price band from equipment, parts, labor, service and margin assumptions. The internal office and storage credentials are excluded.

GrantForge accepts a keyword, applicant filter, sort and page. The Node function restricts its upstream to Grants.gov and only returns selected public fields. Saved results and recent searches stay in the visitor’s browser. Open official notices for authoritative eligibility rules and intermediate dates.

![CoolFlow service desk](desk.jpg)
