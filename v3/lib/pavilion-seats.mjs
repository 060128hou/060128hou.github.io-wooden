// Local X follows the eave beams. X and Z are fractions of the module dimensions.
export const fullFace = {x:0, z:0, width:1, depth:1};
export const bracketFoot = {x:0, z:0, width:0.31, depth:0.38};
export const bracketCap = {x:0, z:0, width:0.90, depth:0.55};

// The two transverse roof frames land directly over the four posts of the starter pavilion.
export const roofFeet = [-110, 110].flatMap(x => [-70, 70].map(z => ({
  x:x / 290, z:z / 220, width:16 / 290, depth:14 / 220
})));
