with open('src/screens/ImageTranslateScreen.tsx', 'r', encoding='utf-8') as f:
    lines = f.readlines()

new_lines = []
i = 0
while i < len(lines):
    line = lines[i]
    if "{/* Connecting Line from OCR Text to Translation Callout */}" in line:
        # replace block up to the circle
        new_lines.append("""                        <defs>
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
                        {/* Connecting Line with clear arrow to Arabic text */}
                        <line
                          x1={`${originX}%`}
                          y1={`${originY}%`}
                          x2={`${ann.calloutPos.x}%`}
                          y2={`${ann.calloutPos.y}%`}
                          stroke={color}
                          strokeWidth={isSelected ? arrowThickness + 2 : arrowThickness + 0.8}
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
                        />
""")
        # skip until </circle> or fill={color} />
        while i < len(lines) and "fill={color}" not in lines[i]:
            i += 1
        i += 1 # skip line with fill={color} />
        continue
    else:
        new_lines.append(line)
        i += 1

with open('src/screens/ImageTranslateScreen.tsx', 'w', encoding='utf-8') as f:
    f.writelines(new_lines)
print("SVG updated successfully!")
