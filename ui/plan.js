const rooms = [
  [10, tr('Гостиная'), 'sofa', 232, 186, '#85f6da', '#24524e', 'M53 40H411V327H53Z', '24,6'],
  [11, tr('Спальня'), 'bed-double', 559, 171, '#adc7ff', '#324671', 'M411 40H707V257H411Z', '15,8'],
  [12, tr('Кухня'), 'cooking-pot', 185, 401, '#ffda9d', '#685137', 'M53 327H318V492H53Z', '12,4'],
  [13, tr('Прихожая'), 'door-open', 410, 407, '#ded1ff', '#504669', 'M318 327H411V257H507V492H318Z', '9,2'],
  [14, tr('Ванная'), 'bath', 606, 348, '#9bdefb', '#255069', 'M507 257H707V441H507Z', '5,6'],
]
const shell =
  'M53 40H707V441H507V492H53ZM411 40V274M411 315V327H285M232 327H53M318 327V348M318 394V492M411 257H434M484 257H707M507 257V308M507 358V441'
const walk =
  'M64 254H90V119Q90 111 99 111H358Q367 111 367 120V300Q367 308 358 308H109Q100 308 100 298V139Q100 131 109 131H336Q345 131 345 140V278Q345 287 336 287H126Q119 287 119 280V159Q119 151 127 151H315Q324 151 324 159V259Q324 267 315 267H151'
function couch(x, y, w, h, r = 6, rx = 0) {
  return (
    '<rect transform="rotate(' +
    rx +
    ' ' +
    x +
    ' ' +
    y +
    ')" x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '"/>'
  )
}
function ellipse(x, y, r, ry = r) {
  return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + r + '" ry="' + ry + '"/>'
}
function plant(x, y) {
  return (
    '<g transform="translate(' +
    x +
    ' ' +
    y +
    ')" fill="#72b59880" stroke="#9ae2beaa">' +
    ellipse(0, 0, 14) +
    Array.from(
      { length: 7 },
      (_, i) => '<path d="M0 0Q-16 -12 0 -21Q10 -15 0 0Z" transform="rotate(' + i * 51 + ')"/>',
    ).join('') +
    '</g>'
  )
}
const furniture = [
  couch(130, 53, 184, 46, 9) +
    couch(130, 60, 55, 72) +
    couch(142, 62, 43, 59) +
    couch(185, 62, 57, 34) +
    couch(242, 62, 57, 34) +
    couch(298, 59, 16, 40) +
    couch(130, 51, 184, 13) +
    couch(201, 239, 83, 29, 14) +
    couch(371, 112, 25, 142, 3) +
    couch(379, 128, 6, 110, 2) +
    plant(87, 75) +
    plant(378, 292),
  couch(489, 56, 141, 137) +
    couch(489, 55, 141, 14) +
    couch(501, 75, 52, 29, 7, -3) +
    couch(566, 72, 52, 29, 7, 3) +
    couch(489, 110, 141, 83) +
    couch(489, 110, 141, 15, 4) +
    couch(448, 57, 32, 33, 3) +
    ellipse(464, 73, 9) +
    couch(639, 57, 32, 33, 3) +
    ellipse(655, 73, 9) +
    couch(569, 223, 125, 23, 2) +
    '<path d="M611 223v23m42 0v-23"/>' +
    plant(672, 190),
  couch(66, 338, 34, 142, 3) +
    couch(100, 445, 138, 35, 3) +
    couch(69, 366, 28, 44, 2) +
    ellipse(77, 377, 5) +
    ellipse(90, 377, 5) +
    ellipse(77, 398, 5) +
    ellipse(90, 398, 5) +
    couch(121, 449, 53, 26) +
    couch(128, 452, 38, 19) +
    couch(243, 395, 47, 56, 20) +
    couch(254, 379, 24, 16) +
    couch(254, 451, 24, 16),
  couch(333, 448, 61, 31, 2) + couch(439, 448, 56, 31, 2) + couch(478, 278, 18, 57, 3) + plant(344, 354),
  couch(638, 270, 56, 158, 9) +
    couch(644, 277, 44, 143, 18) +
    ellipse(664, 290, 5) +
    couch(524, 269, 68, 31, 5) +
    ellipse(558, 284, 21, 11) +
    couch(538, 382, 32, 45, 17) +
    couch(533, 412, 42, 15, 4),
]
function plan(chosen = [], some = false) {
  const parts = rooms
    .map(([id, name, icon, x, y, c, b, path, area], i) => {
      const checked = chosen.includes(id),
        wide = name.length > 7 ? 148 : 132
      return (
        '<g data-room="' +
        id +
        '" class="room ' +
        (checked ? 'picked' : some ? 'dull' : '') +
        '"><path class="floor" fill="' +
        b +
        '" d="' +
        path +
        '"/><path fill="url(#grain)" d="' +
        path +
        '"/><g stroke="' +
        c +
        '" stroke-width="1.3" stroke-opacity=".44" fill="' +
        c +
        '" fill-opacity=".12" class="area">' +
        furniture[i] +
        '</g></g>'
      )
    })
    .join('')
  const labels = rooms
    .map(([id, name, icon, x, y, c, b, path, area]) => {
      const w = name.length > 7 ? 144 : 126
      const on = chosen.includes(id)
      return (
        '<g data-room="' +
        id +
        '" class="room label ' +
        (on ? 'marked' : '') +
        '" transform="translate(' +
        x +
        ' ' +
        y +
        ')"><rect x="' +
        -w / 2 +
        '" y="-19" width="' +
        w +
        '" height="38" rx="19" fill="' +
        (on ? '#76edc5' : '#10181eee') +
        '" stroke="' +
        (on ? '#cbffef' : c) +
        '" stroke-opacity=".36"/><g transform="translate(' +
        (-w / 2 + 13) +
        ' -9) scale(.74)" fill="none" stroke="' +
        (on ? '#122b26' : c) +
        '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        glyphs[on ? 'check' : icon] +
        '</g><text x="12" y="5" text-anchor="middle" fill="' +
        (on ? '#10241c' : '#f0f3f5') +
        '" font-size="15" font-weight="550">' +
        name +
        '</text></g>'
      )
    })
    .join('')
  return (
    '<svg viewBox="0 0 760 530" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="grain" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 0V18H18" stroke="#fff" stroke-opacity=".055" stroke-width="1.6" fill="none"/></pattern><path id="walls" d="' +
    shell +
    '" fill="none" stroke-linejoin="round" stroke-linecap="round"/><radialGradient id="halo"><stop stop-color="#429cff" stop-opacity=".63"/><stop offset="1" stop-color="#429cff" stop-opacity="0"/></radialGradient></defs>' +
    '<use href="#walls" stroke="#4f616b" stroke-width="10" transform="translate(0 6)"/>' +
    parts +
    '<g class="area"><path id="trace" fill="none" stroke="#8ffbd7" stroke-opacity=".62" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" d="' +
    walk +
    '"/><use href="#walls" stroke="#182530" stroke-width="12"/><use href="#walls" stroke="#aab9c5" stroke-width="7"/><use href="#walls" stroke="#d7e4ea" stroke-width="1.6" transform="translate(0 -2)"/>' +
    '<path d="M234 327h48m36 24v41m93 -117v37m25 -55h45m26 54v44" fill="none" stroke="#bce3de" stroke-dasharray="4 4" stroke-width="1.5" opacity=".8"/>' +
    '<path d="M121 40h84m20 0h86m185 0h124M53 151v55m654 -78v66M53 362v54m72 76h64" fill="none" stroke="#253744" stroke-width="5"/><path d="M121 40h84m20 0h86m185 0h124M53 151v55m654 -78v66M53 362v54m72 76h64" fill="none" stroke="#92d4e4" stroke-width="2"/>' +
    '<g transform="translate(66 257)"><rect x="-12" y="-23" width="19" height="46" rx="4" fill="#19242b" stroke="#acb3bc" stroke-width="2"/><path stroke="#68ffd1" stroke-width="3" d="M-5 -9v18"/></g><g id="bot" transform="translate(151 267)"><circle r="42" fill="url(#halo)"/><circle r="24" fill="none" stroke="#168aff" stroke-width="1.5" opacity=".7"/><circle cy="3" r="18" fill="#101819"/><circle r="18" fill="#fff" stroke="#d1dce4" stroke-width="2"/><path d="M-15 -4Q-4 -1 -4 -15" fill="none" stroke="#bdcbd3" stroke-width="1.3"/><circle cx="4" cy="-4" r="5" fill="#d2dde0" stroke="#bcc8ca"/><path d="M-6 10l-4 -4" stroke="#147bff" stroke-width="3" stroke-linecap="round"/></g></g>' +
    labels +
    '</svg>'
  )
}
