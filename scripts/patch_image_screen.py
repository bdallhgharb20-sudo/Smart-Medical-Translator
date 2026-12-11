with open('src/screens/ImageTranslateScreen.tsx', 'r', encoding='utf-8') as f:
    s = f.read()

target = """                        {/* Connecting Line from OCR Text to Translation Callout */}
                        <line
                          x1={`${originX}%`}
                          y1={`${originY}%`}
                          x2={`${ann.calloutPos.x}%`}
                          y2={`${ann.calloutPos.y}%`}
                          stroke={color}
                          strokeWidth={isSelected ? arrowThickness + 1.5 : arrowThickness}
                          strokeDasharray={ann.confidence && ann.confidence < 45 ? '4 3' : 'none'}
                          opacity={isSelected ? 1 : 0.85}
                        />
                        {/* Anchor circle at the real English text position */}
                        <circle
                          cx={`${originX}%`}
                          cy={`${originY}%`}
                          r={isSelected ? 6 : 4}
                          fill={color}
                        />"""

replacement = """                        <defs>
                          <marker
                            id={`arrowhead-${ann.id}`}
                            markerWidth="8"
                            markerHeight="8"
                            refX="6"
                            refY="4"
                            orient="auto"
                          >
                            <polygon points="0 0, 8 4, 0 8" fill={color} />
                          </marker>
                        </defs>
                        {/* Connecting Line with Arrowhead from OCR Word to Arabic Callout */}
                        <line
                          x1={`${originX}%`}
                          y1={`${originY}%`}
                          x2={`${ann.calloutPos.x}%`}
                          y2={`${ann.calloutPos.y}%`}
                          stroke={color}
                          strokeWidth={isSelected ? arrowThickness + 2 : arrowThickness + 0.5}
                          strokeDasharray={ann.confidence && ann.confidence < 45 ? '4 3' : 'none'}
                          markerEnd={`url(#arrowhead-${ann.id})`}
                          opacity={isSelected ? 1 : 0.9}
                        />
                        {/* Anchor circle at the real English text position */}
                        <circle
                          cx={`${originX}%`}
                          cy={`${originY}%`}
                          r={isSelected ? 5 : 3.5}
                          fill={color}
                        />"""

if target in s:
    s = s.replace(target, replacement)
    print("SVG lines replaced successfully!")
else:
    print("Target not found for SVG replacement")

old_span = '<span className="font-extrabold block text-xs">{ann.arabicText}</span>'
new_span = '<span className="font-extrabold block text-xs" style={{ color: color }}>{ann.arabicText}</span>'
if old_span in s:
    s = s.replace(old_span, new_span)
    print("Arabic card span replaced successfully!")

with open('src/screens/ImageTranslateScreen.tsx', 'w', encoding='utf-8') as f:
    f.write(s)
