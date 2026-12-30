// Indices belong to the local body palette, not to the whole file.
// The hull markings, ram rods and cockpit panes use different finishes.
const WHITE = 1, SIGNAL = 2, WINDOW = 3, OBJECTIVE = 4, BAFFLE = 5, SQUARE = 6;
const finishes = {
  'highmacs-a': {4:OBJECTIVE, 21:OBJECTIVE, 22:WHITE, 19:SIGNAL},
  vw1: {15:OBJECTIVE, 7:OBJECTIVE, 12:WHITE, 14:SIGNAL},
  autruche: {13:OBJECTIVE, 14:SQUARE, 15:SIGNAL, 16:SIGNAL},
  panther: {10:WINDOW, 11:SIGNAL, 12:WHITE, 13:SIGNAL, 14:SIGNAL},
  tiger: {4:SIGNAL, 5:SIGNAL, 16:SQUARE, 18:WINDOW, 19:OBJECTIVE, 20:OBJECTIVE, 21:OBJECTIVE},
  sturmtiger: {4:SIGNAL, 5:SIGNAL, 17:SQUARE, 19:WINDOW, 20:OBJECTIVE, 21:OBJECTIVE, 22:OBJECTIVE},
  m2a3: {8:WINDOW, 11:SIGNAL, 12:WHITE, 15:SIGNAL},
  leopard3: {9:WINDOW, 10:WHITE, 14:SIGNAL, 15:SIGNAL, 18:WINDOW},
  marder2: {10:WINDOW, 11:WHITE, 12:SIGNAL, 13:SIGNAL, 16:WINDOW},
  ah64d: {8:SIGNAL, 13:OBJECTIVE, 14:OBJECTIVE, 15:SIGNAL},
  rah66: {30:WINDOW, 31:OBJECTIVE, 32:OBJECTIVE, 38:WINDOW}
};

// Every lamp needs its own local coordinates, even on a mirrored pair.
// Join the triangles of each lens across the normal splits at bevels.
function lensCoordinates(position, ids, faces, optic, selected, tigerLamps) {
  if (!selected.length) return;
  const parent = new Uint32Array(position.count);
  const root = i => {
    while (i !== parent[i]) i = parent[i] = parent[parent[i]];
    return i;
  };
  const seams = new Map(), p = position.array;
  for (const i of selected) {
    const key = [ids[i], p[3*i], p[3*i+1], p[3*i+2]].join(',');
    parent[i] = seams.get(key) ?? i;
    seams.set(key, parent[i]);
  }
  for (let j = 0; j < faces.length; j += 3) {
    const a = faces[j], b = faces[j+1], c = faces[j+2];
    if (!optic[3*a] || optic[3*a] === BAFFLE) continue;
    const r = root(a);
    parent[root(b)] = r;
    parent[root(c)] = r;
  }
  const boxes = new Map();
  for (const i of selected) {
    const r = root(i);
    let box = boxes.get(r);
    if (!box) {
      // Rectangular white headlamps face forward. Use the narrowest axis for round lenses.
      box = {min:[Infinity,Infinity,Infinity], max:[-Infinity,-Infinity,-Infinity],
        frontPlane: tigerLamps && optic[3*i] >= SQUARE};
      boxes.set(r,box);
    }
    for (let k = 0; k < 3; k++) {
      box.min[k] = Math.min(box.min[k], p[3*i+k]);
      box.max[k] = Math.max(box.max[k], p[3*i+k]);
    }
  }
  for (const box of boxes.values()) {
    box.span = box.max.map((v,k) => v - box.min[k]);
    const depth = box.frontPlane ? 1 : box.span.indexOf(Math.min(...box.span));
    box.plane = [0,1,2].filter(k => k !== depth);
  }
  for (const i of selected) {
    const {min,span,plane} = boxes.get(root(i));
    for (let k = 0; k < 2; k++) {
      const axis = plane[k];
      optic[3*i+k+1] = Math.round(255*(p[3*i+axis]-min[axis])/Math.max(.001,span[axis]));
    }
  }
}

export function optics(desc, group, geometry, levels, material) {
  const {position, skinIndex, surface} = geometry.attributes;
  const id = desc.model, body = group.name === 'body';
  const palette = body ? finishes[id] : null;
  const optic = new Uint8Array(3*position.count);
  if (!palette) return optic;
  const selected = [];
  const tigerLamps = id === 'tiger' || id === 'sturmtiger';
  const scope = id === 'panther' ? desc.bones.findIndex(([name]) => name === 'Scope') : -1;
  for (let i = 0; i < position.count; i++) {
    const m = material[i];
    let kind = palette[m];
    if (!kind || surface.getX(i)%4 || surface.getY(i)) continue;
    if (id === 'ah64d' && m === 14 && position.getX(i) > -5.1) continue;
    if (id === 'panther' && m === 10 && skinIndex.getX(i) === scope) kind = OBJECTIVE;
    optic[3*i] = kind;
    selected.push(i);
  }
  lensCoordinates(position,material,levels[0].array,optic,selected,tigerLamps);
  if (id === 'highmacs-a' || id === 'vw1') openIntakes(desc,geometry,levels,optic);
  return optic;
}

// The grille lies in front of the octagonal back plate. Use its bounds
// in the rest pose: rebuilding either body can reorder the material table.
// The movable vanes have their own bones and the lip is outside this box.
function openIntakes(desc, geometry, levels, optic) {
  const {position, skinIndex, color, surface} = geometry.attributes;
  const chest = desc.bones.findIndex(([name]) => name === 'Chest');
  const bars = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) !== chest) continue;
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    if (z <= 7.30 || z >= 7.88 || x <= .36 || x >= 1.74) continue;
    if (x > .63 && x < 1.47 && y > .80 && y < .87) bars[i] = 1;
    if (Math.abs(y - .959) < .001 && z > 7.35) {
      optic[3*i] = BAFFLE;
      surface.setXY(i, 0, 0);
      color.setXYZ(i, .039, .047, .055);
    }
  }
  for (const index of levels) {
    const faces = index.array;
    let end = 0;
    for (let j = 0; j < faces.length; j += 3) {
      const a = faces[j], b = faces[j+1], c = faces[j+2];
      if (bars[a] && bars[b] && bars[c]) continue;
      faces[end++] = a;
      faces[end++] = b;
      faces[end++] = c;
    }
    index.array = faces.subarray(0, end);
    index.count = end;
  }
}

// Use the stage's actual hemispheric sky/ground lighting. The reflector
// sits behind the glass, so its centre shifts as the eye moves off axis.
// No transparent draw pass: the parts and the surrounding armour stay opaque.
export function opticalFinish(shader) {
  const varying = 'varying vec3 lensData;\n';
  shader.vertexShader = varying + 'attribute vec3 optic;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n lensData = optic;');
  shader.fragmentShader = varying + shader.fragmentShader
    .replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      float lensKind = lensData.x;
      if (lensKind > .5) {
        metalnessFactor = 0.;
        roughnessFactor = lensKind > 5.5 ? .29 : lensKind > 4.5 ? .98 : (lensKind < 2.5 ? .27 : .19);
      }
    `)
    .replace('#include <opaque_fragment>', `
      vec2 pane = lensData.yz*(2./255.)-1.;
      vec2 du = dFdx(pane), dv = dFdy(pane);
      vec3 dxEye = dFdx(vViewPosition), dyEye = dFdy(vViewPosition);
      if (lensKind > 4.5 && lensKind < 5.5) {
        outgoingLight = totalDiffuse * .55;
      } else if (lensKind > .5) {
        vec3 eye = geometryViewDir;
        float facing = saturate(dot(eye,normal));
        vec3 reflected = reflect(-eye,normal);
        vec3 sky = vec3(0.), ground = vec3(0.);
        float elevation = 0.;
        #if NUM_HEMI_LIGHTS > 0
          sky = hemisphereLights[0].skyColor;
          ground = hemisphereLights[0].groundColor;
          elevation = dot(reflected,hemisphereLights[0].direction);
        #endif
        vec3 horizon = mix(.22*ground,sky,smoothstep(-.09,.12,elevation));
        horizon *= .63 + .37*(1.-abs(elevation));
        float fresnel = .042 + .76*pow(1.-facing,5.);
        vec3 upane = dxEye*dv.y-dyEye*du.y;
        vec3 vpane = dyEye*du.x-dxEye*dv.x;
        vec2 slope = vec2(dot(upane,eye),dot(vpane,eye)) *
          inversesqrt(max(vec2(1e-16),vec2(dot(upane,upane),dot(vpane,vpane)))) *
          sign(du.x*dv.y-du.y*dv.x);
        float footprint = max(length(du),length(dv));
        float detail = 1.-smoothstep(.14,.66,footprint);
        vec2 inside = pane + slope * .32;
        float radius = length(inside);
        vec3 underGlass;
        if (lensKind > 5.5) {
          // Square fluted glass and a rectangular reflector across the entire aperture.
          vec2 offset = pane + .12*slope;
          float edge = max(abs(pane.x),abs(pane.y));
          float rim = smoothstep(.82,.96,edge)*detail;
          float grooves = cos(34.*offset.x)*(1.-smoothstep(.025,.16,footprint));
          float rise = smoothstep(-.37,.30,elevation*.52-offset.y+.05*grooves);
          vec3 tint = vec3(.91,.94,.92);
          vec3 silver = mix(ground*.53,sky*.84,rise)*tint;
          underGlass = mix(totalDiffuse*.12 + silver*(.37+.038*grooves),totalDiffuse*.048,rim);
        } else if (lensKind < 2.5) {
          // Curved silver reflector and a recessed central lamp. Flutes
          // break up the reflected sky, fading out before they alias.
          float facets = .08*sin(inside.x*27.)*(1.-smoothstep(.018,.12,footprint));
          float bowl = smoothstep(-.24,.20,elevation*.55-inside.y+facets);
          float edge = 1.-smoothstep(.76,1.16,radius);
          float socket = smoothstep(.11,.22,radius);
          float returnLight = mix(.34,(.16+.71*bowl)*edge*socket,detail);
          vec3 tint = lensKind < 1.5 ? vec3(.86,.88,.84) : diffuseColor.rgb;
          underGlass = totalDiffuse*.10 + tint*mix(ground,sky,bowl)*returnLight*.48;
        } else {
          float border = max(abs(inside.x),abs(inside.y));
          float recess = 1.-smoothstep(.74,1.04,border);
          underGlass = totalDiffuse*mix(.095,.18,recess);
          if (lensKind > 3.5) {
            // A coated cover reflects the full field. Only the recessed
            // edges shift behind it. Leave any actual lens shape to the mesh.
            vec3 tint = diffuseColor.rgb;
            float peak = max(max(tint.r,tint.g),max(tint.b,.025));
            vec3 coating = mix(vec3(1.),tint/peak,.62);
            float rise = elevation + .19*pane.y;
            float skylight = smoothstep(-.19,.21,rise);
            horizon = mix(ground*.19,sky*.96,skylight)*coating;
            horizon *= 1.-.32*abs(elevation);
            fresnel = .064 + .71*pow(1.-facing,5.);
            float depth = smoothstep(-1.02,.94,inside.y);
            underGlass = totalDiffuse*mix(.14,.32,recess)*mix(.74,1.08,depth);
          }
        }
        outgoingLight = mix(underGlass,horizon,fresnel)+totalSpecular;
      }
      #include <opaque_fragment>
    `);
}
