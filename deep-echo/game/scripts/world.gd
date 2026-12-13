class_name DeepEchoWorld
extends Node3D

var rock_material: StandardMaterial3D
var metal_material: StandardMaterial3D
var light_material: StandardMaterial3D
var cyan_material: StandardMaterial3D
var amber_material: StandardMaterial3D
var site_roots: Array[Node3D] = []
var fish_groups: Array[MultiMeshInstance3D] = []
var fish_origins: Array[Vector3] = []
var fish_phase: Array[float] = []
var rings: Array[MeshInstance3D] = []
var pulse_age: Array[float] = []
var time := 0.0
var rng := RandomNumberGenerator.new()
var detail_rng := RandomNumberGenerator.new()
var noise := FastNoiseLite.new()
var home_root: Node3D
var sub_root: Node3D
var nose_light: SpotLight3D
var terrain_node: MeshInstance3D
var terrain_material: StandardMaterial3D
var hull_material: StandardMaterial3D
var dark_metal_material: StandardMaterial3D
var detail_materials: Array[StandardMaterial3D] = []
var detail_groups: Array[MultiMeshInstance3D] = []
var spores_node: MultiMeshInstance3D
var low_quality := false

const TERRAIN_STEPS := 120
const TERRAIN_SPACING := 13.0

func _ready() -> void:
	rng.seed = 4172026
	noise.seed = 417
	noise.frequency = 0.016
	_build_materials()
	_build_environment()
	_build_terrain()
	_build_home()
	_build_sites()
	_build_basalt()
	_build_life()
	# Separate seed leaves the established terrain, columns and route unchanged.
	detail_rng.seed = 720417
	_build_seabed_details()
	_build_structure_details()
	_build_boundaries()

func mat(color: Color, emission: float = 0.0, metallic: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.79
	m.metallic = metallic
	if emission > 0:
		m.emission_enabled = true
		m.emission = color
		m.emission_energy_multiplier = emission
	return m

func _build_materials() -> void:
	# Small, shared mipmapped noise textures work in Compatibility/WebGL 2.
	# They are local surface detail, never a replacement for the terrain geometry.
	var sand := _noise_texture(934, 0.038, PackedColorArray([Color("66736f"), Color("a9aba0"), Color("d3c8a9")]))
	var stone := _noise_texture(125, 0.052, PackedColorArray([Color("1e303a"), Color("455962"), Color("687476")]))
	var corrosion := _noise_texture(572, 0.028, PackedColorArray([Color("253e49"), Color("527179"), Color("996d49"), Color("67472f")]), PackedFloat32Array([0.0, 0.57, 0.66, 1.0]))
	var micro_normal := _noise_texture(723, 0.16, PackedColorArray([Color.BLACK, Color.WHITE]), PackedFloat32Array(), true)
	var rock_normal := _noise_texture(422, 0.052, PackedColorArray([Color.BLACK, Color.WHITE]), PackedFloat32Array(), true)
	terrain_material = mat(Color.WHITE)
	terrain_material.vertex_color_use_as_albedo = true
	terrain_material.albedo_texture = sand
	terrain_material.roughness = 0.96
	terrain_material.normal_enabled = true
	terrain_material.normal_texture = micro_normal
	terrain_material.normal_scale = 0.62
	# Explicitly opaque, single sided. Winding and vertex normals provide the top face.
	terrain_material.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED
	terrain_material.cull_mode = BaseMaterial3D.CULL_BACK
	detail_materials.append(terrain_material)
	rock_material = mat(Color("acbec3"))
	rock_material.albedo_texture = stone
	rock_material.roughness = 0.94
	rock_material.normal_enabled = true
	rock_material.normal_texture = rock_normal
	rock_material.normal_scale = 0.8
	_triplanar(rock_material, 0.25)
	metal_material = mat(Color.WHITE, 0, 0.62)
	metal_material.albedo_texture = corrosion
	metal_material.roughness = 0.72
	metal_material.normal_enabled = true
	metal_material.normal_texture = micro_normal
	metal_material.normal_scale = 0.35
	_triplanar(metal_material, 0.45)
	hull_material = mat(Color("dfbf76"), 0, 0.48)
	hull_material.albedo_texture = sand
	hull_material.roughness = 0.46
	hull_material.normal_enabled = true
	hull_material.normal_texture = micro_normal
	hull_material.normal_scale = 0.2
	_triplanar(hull_material, 1.8)
	dark_metal_material = mat(Color("47606a"), 0, 0.72)
	dark_metal_material.albedo_texture = corrosion
	dark_metal_material.roughness = 0.53
	dark_metal_material.normal_enabled = true
	dark_metal_material.normal_texture = micro_normal
	dark_metal_material.normal_scale = 0.3
	_triplanar(dark_metal_material, 0.8)
	light_material = mat(Color("c4ffff"), 2.0)
	cyan_material = mat(Color("29ddc4"), 1.2)
	amber_material = mat(Color("ffc579"), 1.5)

func _triplanar(material: StandardMaterial3D, scale_value: float) -> void:
	material.uv1_triplanar = true
	material.uv1_triplanar_sharpness = 5.0
	material.uv1_scale = Vector3.ONE * scale_value
	detail_materials.append(material)

func _noise_texture(seed_value: int, frequency: float, colors: PackedColorArray, offsets: PackedFloat32Array = PackedFloat32Array(), normal_map: bool = false) -> NoiseTexture2D:
	var source := FastNoiseLite.new()
	source.seed = seed_value
	source.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	source.frequency = frequency
	source.fractal_octaves = 3
	var texture := NoiseTexture2D.new()
	texture.width = 256
	texture.height = 256
	texture.seamless = true
	texture.generate_mipmaps = true
	texture.noise = source
	texture.as_normal_map = normal_map
	texture.bump_strength = 0.9
	if not normal_map:
		var gradient := Gradient.new()
		gradient.colors = colors
		if offsets.is_empty():
			var stops := PackedFloat32Array()
			for i in range(colors.size()):
				stops.append(float(i) / maxf(1, colors.size() - 1))
			gradient.offsets = stops
		else:
			gradient.offsets = offsets
		texture.color_ramp = gradient
	return texture

func _build_environment() -> void:
	var env_node := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("020e1c")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("366b80")
	env.ambient_light_energy = 0.75
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.fog_enabled = true
	env.fog_light_color = Color("07364b")
	env.fog_light_energy = 0.7
	env.fog_density = 0.0085
	env.fog_sky_affect = 1.0
	env_node.environment = env
	add_child(env_node)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-65, -25, 0)
	sun.light_color = Color("68a3ba")
	sun.light_energy = 1.15
	sun.shadow_enabled = false
	add_child(sun)
	# The rippled surface is a physical ceiling and an illuminated plane.
	var surface := PlaneMesh.new()
	surface.size = Vector2(2100, 2100)
	var surface_mat := mat(Color(0.04, 0.24, 0.32, 0.3), 0.2)
	surface_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	surface_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mesh_at(self, surface, surface_mat, Vector3(0, 0, -300))

func floor_height(x: float, z: float) -> float:
	var h := -40.0 - clampf((80.0 - z) * 0.175, 0, 157)
	h += noise.get_noise_2d(x, z) * 14.0 + sin(x * 0.009 + z * 0.018) * 3.5
	for i in range(3):
		var p: Vector3 = DeepEchoMission.SITE_POSITIONS[i]
		var d := Vector2(x - p.x, z - p.z).length()
		if d < 80:
			h = lerpf(h, p.y - 12.5, pow(1.0 - d / 80.0, 0.6))
	return clampf(h, -205, -30)

func _build_terrain() -> void:
	var vertices := PackedVector3Array()
	var colors := PackedColorArray()
	var uv := PackedVector2Array()
	var indices := PackedInt32Array()
	var row := TERRAIN_STEPS + 1
	for z in range(row):
		for x in range(row):
			var wx := (x - TERRAIN_STEPS / 2.0) * TERRAIN_SPACING
			var wz := 430.0 - z * TERRAIN_SPACING
			var h := floor_height(wx, wz)
			vertices.append(Vector3(wx, h, wz))
			uv.append(Vector2(wx, wz) * 0.22)
			var n := (noise.get_noise_2d(wx * 2.4, wz * 2.4) + 1.0) * 0.5
			colors.append(Color("354e53").lerp(Color("71827b"), n * 0.85))
	for z in range(TERRAIN_STEPS):
		for x in range(TERRAIN_STEPS):
			var a := z * row + x
			# Rows run towards -Z. Godot front faces are CLOCKWISE: looking down
			# from +Y the north/east order below faces the water, not the subsoil.
			indices.append_array(PackedInt32Array([a, a + row, a + 1, a + 1, a + row, a + row + 1]))
	var normals := PackedVector3Array()
	normals.resize(vertices.size())
	for i in range(0, indices.size(), 3):
		var a := indices[i]
		var b := indices[i + 1]
		var c := indices[i + 2]
		# Reverse cross product matches Godot's clockwise front face. Area-weighted
		# accumulation keeps smooth slopes while every face and normal points up.
		var face_normal := (vertices[c] - vertices[a]).cross(vertices[b] - vertices[a])
		normals[a] += face_normal
		normals[b] += face_normal
		normals[c] += face_normal
	for i in range(normals.size()):
		normals[i] = normals[i].normalized()
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_TEX_UV] = uv
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var tool := SurfaceTool.new()
	tool.create_from(mesh, 0)
	tool.generate_tangents()
	mesh = tool.commit()
	terrain_node = mesh_at(self, mesh, terrain_material, Vector3.ZERO)
	terrain_node.name = "Seabed"
	var body := StaticBody3D.new()
	body.name = "SeabedCollision"
	var collision := CollisionShape3D.new()
	collision.shape = mesh.create_trimesh_shape()
	# Upward front faces handle contact; a second collision side is unnecessary.
	(collision.shape as ConcavePolygonShape3D).backface_collision = false
	body.add_child(collision)
	terrain_node.add_child(body)

func mesh_at(parent: Node3D, mesh: Mesh, material: Material, pos: Vector3, size: Vector3 = Vector3.ONE) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = material
	node.position = pos
	node.scale = size
	parent.add_child(node)
	return node

func box(parent: Node3D, pos: Vector3, size: Vector3, material: Material, collision: bool = false) -> MeshInstance3D:
	var mesh := BoxMesh.new()
	mesh.size = size
	var node := mesh_at(parent, mesh, material, pos)
	if collision:
		var body := StaticBody3D.new()
		var shape := CollisionShape3D.new()
		var box_shape := BoxShape3D.new()
		box_shape.size = size
		shape.shape = box_shape
		body.add_child(shape)
		node.add_child(body)
	return node

func cylinder(parent: Node3D, pos: Vector3, radius: float, height: float, material: Material, sides: int = 16) -> MeshInstance3D:
	var mesh := CylinderMesh.new()
	mesh.top_radius = radius
	mesh.bottom_radius = radius
	mesh.height = height
	mesh.radial_segments = sides
	mesh.rings = 1
	return mesh_at(parent, mesh, material, pos)

func orb(parent: Node3D, pos: Vector3, radius: float, material: Material) -> MeshInstance3D:
	var mesh := SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius * 2
	mesh.radial_segments = 12
	mesh.rings = 6
	return mesh_at(parent, mesh, material, pos)

func torus(parent: Node3D, pos: Vector3, radius: float, thickness: float, material: Material) -> MeshInstance3D:
	var mesh := TorusMesh.new()
	mesh.inner_radius = radius - thickness
	mesh.outer_radius = radius + thickness
	mesh.rings = 48
	mesh.ring_segments = 8
	return mesh_at(parent, mesh, material, pos)

func glow_light(parent: Node3D, pos: Vector3, color: Color, energy: float, range_value: float) -> OmniLight3D:
	var light := OmniLight3D.new()
	light.position = pos
	light.light_color = color
	light.light_energy = energy
	light.omni_range = range_value
	light.omni_attenuation = 1.5
	parent.add_child(light)
	return light

func _build_home() -> void:
	home_root = Node3D.new()
	home_root.position = DeepEchoMission.HOME
	add_child(home_root)
	box(home_root, Vector3(0, -6, 3), Vector3(32, 2.0, 36), metal_material, true)
	box(home_root, Vector3(-11, 0, 10), Vector3(10, 12, 15), metal_material, true)
	box(home_root, Vector3(11, -1, 10), Vector3(6, 10, 15), metal_material, true)
	box(home_root, Vector3(0, 6, 10), Vector3(32, 2, 17), metal_material, true)
	for side in [-1.0, 1.0]:
		for x in range(7):
			box(home_root, Vector3(side * 6.5, -4.7, -11 + x * 4), Vector3(0.22, 0.18, 1.8), cyan_material)
		for z in [-2.0, 12.0]:
			cylinder(home_root, Vector3(side * 13, -18, z), 1.0, 30, metal_material)
			orb(home_root, Vector3(side * 11, 6, 4), 0.55, amber_material)
	var dock := torus(home_root, Vector3(0, 0, 7), 5.3, 0.22, cyan_material)
	dock.rotation.x = PI / 2
	for i in range(8):
		box(home_root, Vector3(-14 + i * 4, 3.5, 1.4), Vector3(2.3, 1.0, 0.08), amber_material)
	glow_light(home_root, Vector3(0, 0, -2), Color("4cdec9"), 6.0, 42)
	glow_light(home_root, Vector3(0, 4, 14), Color("ffcf89"), 4.0, 32)
	# A communications mast and structural antenna make home legible at a distance.
	cylinder(home_root, Vector3(-10, 16, 12), 0.3, 18, metal_material)
	orb(home_root, Vector3(-10, 25, 12), 0.7, cyan_material)
	var label := Label3D.new()
	label.text = "N E R E I D  /  0 7"
	label.font_size = 68
	label.pixel_size = 0.012
	label.position = Vector3(0, 6.0, 1.2)
	label.modulate = Color("bdece4")
	home_root.add_child(label)

func _build_sites() -> void:
	for i in range(3):
		var root := Node3D.new()
		root.position = DeepEchoMission.SITE_POSITIONS[i]
		add_child(root)
		site_roots.append(root)
		var ring := torus(root, Vector3(0, -3, 0), 7, 0.12, cyan_material)
		ring.rotation.x = 0
		cylinder(root, Vector3(0, -7, 0), 0.55, 13, metal_material)
		orb(root, Vector3(0, 0, 0), 0.85, cyan_material if i != 2 else amber_material)
		glow_light(root, Vector3(0, 3, 0), Color("42e5cd") if i != 2 else Color("ffb06a"), 5, 38)
		for j in range(4):
			var angle := j * TAU / 4
			var post := Vector3(sin(angle) * 8.0, -6.0, cos(angle) * 8.0)
			cylinder(root, post, 0.24, 10, metal_material)
			orb(root, post + Vector3.UP * 5, 0.35, cyan_material)
		if i == 0:
			for j in range(35):
				var a := rng.randf_range(0, TAU)
				var r := rng.randf_range(10, 42)
				var p := Vector3(cos(a) * r, -10, sin(a) * r)
				var h := rng.randf_range(3, 12)
				var stalk := cylinder(root, p + Vector3.UP * h / 2, 0.16, h, cyan_material, 6)
				stalk.rotation.z = rng.randf_range(-0.24, 0.24)
				orb(root, p + Vector3.UP * h, rng.randf_range(0.35, 1.0), cyan_material)
		elif i == 1:
			var ruin := Node3D.new()
			ruin.position = Vector3(15, -6, -10)
			ruin.rotation.z = -0.16
			root.add_child(ruin)
			box(ruin, Vector3.ZERO, Vector3(28, 8, 14), metal_material, true)
			box(ruin, Vector3(0, 5, 0), Vector3(23, 2, 12), rock_material, true)
			for j in range(6):
				box(ruin, Vector3(-10 + j * 4, 1, 7.1), Vector3(1.8, 1.1, 0.1), amber_material)
			for j in range(4):
				var arch := torus(ruin, Vector3(0, -2, -18 + j * 5), 5, 0.24, metal_material)
				arch.rotation.x = PI / 2
			cylinder(root, Vector3(-15, -3, 3), 0.5, 19, metal_material)
			var dish := torus(root, Vector3(-15, 7, 3), 4.5, 0.55, metal_material)
			dish.rotation.z = 0.8
		else:
			for j in range(17):
				var a := rng.randf_range(0, TAU)
				var r := rng.randf_range(12, 38)
				var h := rng.randf_range(5, 23)
				var pos := Vector3(cos(a) * r, -13 + h / 2, sin(a) * r)
				var vent := cylinder(root, pos, rng.randf_range(1.4, 3.3), h, rock_material, 7)
				vent.rotation.z = rng.randf_range(-0.1, 0.1)
				orb(root, pos + Vector3.UP * h / 2, 0.6, amber_material)
				for k in range(3):
					orb(root, pos + Vector3.UP * (h / 2 + 2 + k * 2), 0.4 + k * 0.3, mat(Color(0.12, 0.3, 0.28, 0.25), 0.1))

func _build_basalt() -> void:
	var column_mesh := CylinderMesh.new()
	column_mesh.top_radius = 1
	column_mesh.bottom_radius = 1.08
	column_mesh.height = 1
	column_mesh.radial_segments = 6
	column_mesh.rings = 1
	var columns := MultiMesh.new()
	columns.transform_format = MultiMesh.TRANSFORM_3D
	columns.use_colors = true
	columns.mesh = column_mesh
	columns.instance_count = 360
	var cm := rock_material.duplicate() as StandardMaterial3D
	cm.albedo_color = Color.WHITE
	cm.vertex_color_use_as_albedo = true
	detail_materials.append(cm)
	var node := MultiMeshInstance3D.new()
	node.multimesh = columns
	node.material_override = cm
	add_child(node)
	for i in range(360):
		var x := rng.randf_range(-620, 620)
		var z := rng.randf_range(-990, 300)
		var h := rng.randf_range(3, 18)
		var radius := rng.randf_range(1.4, 5)
		# Keep the navigation corridor and extraction points clear.
		for p in DeepEchoMission.SITE_POSITIONS:
			if Vector2(x - p.x, z - p.z).length() < 43:
				x += 80
		var origin := Vector3(x, floor_height(x, z) + h * 0.45, z)
		var basis := Basis(Vector3.UP, rng.randf_range(-0.2, 0.2)).scaled(Vector3(radius, h, radius))
		columns.set_instance_transform(i, Transform3D(basis, origin))
		columns.set_instance_color(i, Color("84999e").lerp(Color("c1c6b5"), rng.randf()))
		# Only tall columns carry detailed collision; all smaller rocks use the sea floor.
		if i % 3 == 0:
			var body := StaticBody3D.new()
			body.position = origin
			var shape := CollisionShape3D.new()
			var cylinder_shape := CylinderShape3D.new()
			cylinder_shape.radius = radius * 0.94
			cylinder_shape.height = h
			shape.shape = cylinder_shape
			body.add_child(shape)
			add_child(body)
	var rock_mesh := SphereMesh.new()
	rock_mesh.radius = 1
	rock_mesh.height = 2
	rock_mesh.radial_segments = 7
	rock_mesh.rings = 4
	var rocks := MultiMesh.new()
	rocks.transform_format = MultiMesh.TRANSFORM_3D
	rocks.mesh = rock_mesh
	rocks.instance_count = 330
	var rocks_node := MultiMeshInstance3D.new()
	rocks_node.multimesh = rocks
	rocks_node.material_override = rock_material
	add_child(rocks_node)
	for i in range(330):
		var x := rng.randf_range(-650, 650)
		var z := rng.randf_range(-1000, 320)
		var s := rng.randf_range(1, 5)
		var basis := Basis(Vector3.UP, rng.randf_range(0, TAU)).scaled(Vector3(s * 1.4, s * 0.55, s))
		rocks.set_instance_transform(i, Transform3D(basis, Vector3(x, floor_height(x, z), z)))

func _build_life() -> void:
	# One MultiMesh per shoal; transform updates are CPU-light and Web compatible.
	var fish_mesh := PrismMesh.new()
	fish_mesh.size = Vector3(0.36, 0.6, 1.3)
	for group in range(5):
		var center := Vector3(rng.randf_range(-260, 260), -rng.randf_range(35, 120), -group * 170.0)
		center.y = maxf(center.y, floor_height(center.x, center.z) + 23)
		var multi := MultiMesh.new()
		multi.transform_format = MultiMesh.TRANSFORM_3D
		multi.mesh = fish_mesh
		multi.instance_count = 24
		var fish_node := MultiMeshInstance3D.new()
		fish_node.multimesh = multi
		fish_node.material_override = mat(Color("53abb7"), 0.25, 0.25)
		add_child(fish_node)
		fish_groups.append(fish_node)
		fish_origins.append(center)
		fish_phase.append(rng.randf_range(0, TAU))
	var spore_mesh := SphereMesh.new()
	spore_mesh.radius = 0.065
	spore_mesh.height = 0.13
	spore_mesh.radial_segments = 4
	spore_mesh.rings = 2
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.mesh = spore_mesh
	multi.instance_count = 1000
	spores_node = MultiMeshInstance3D.new()
	spores_node.name = "MarineSnow"
	spores_node.multimesh = multi
	spores_node.material_override = mat(Color("548f98"), 0.8)
	add_child(spores_node)
	for i in range(1000):
		var p := Vector3(rng.randf_range(-430, 430), -rng.randf_range(6, 190), rng.randf_range(-900, 180))
		multi.set_instance_transform(i, Transform3D(Basis.IDENTITY, p))
	# A luminous route ribbon of sparse seafloor markers.
	var previous := DeepEchoMission.HOME
	for target in DeepEchoMission.SITE_POSITIONS:
		var delta: Vector3 = target - previous
		var count := int(delta.length() / 24)
		for j in range(count):
			var p: Vector3 = previous.lerp(target, float(j + 1) / maxf(count, 1))
			p.y = floor_height(p.x, p.z) + 1.0
			orb(self, p, 0.22, cyan_material)
		previous = target

func _build_seabed_details() -> void:
	var pebble_mesh := SphereMesh.new()
	pebble_mesh.radius = 1.0
	pebble_mesh.height = 2.0
	pebble_mesh.radial_segments = 7
	pebble_mesh.rings = 3
	var tube_mesh := CylinderMesh.new()
	tube_mesh.top_radius = 0.055
	tube_mesh.bottom_radius = 0.11
	tube_mesh.height = 1.0
	tube_mesh.radial_segments = 5
	var tube_material := mat(Color("598b83"), 0.12)
	var landmarks: Array[Vector3] = [DeepEchoMission.HOME]
	landmarks.append_array(DeepEchoMission.SITE_POSITIONS)
	for patch in range(landmarks.size()):
		var center := landmarks[patch]
		var pebbles := _detail_batch("SeabedPebbles%d" % patch, pebble_mesh, rock_material, 180)
		var tubes := _detail_batch("BenthicLife%d" % patch, tube_mesh, tube_material, 72)
		for i in range(180):
			var angle := detail_rng.randf_range(0, TAU)
			var radius := detail_rng.randf_range(11, 92)
			var p := center + Vector3(cos(angle) * radius, 0, sin(angle) * radius)
			var s := detail_rng.randf_range(0.12, 0.7)
			p.y = floor_height(p.x, p.z) + s * 0.12
			var basis := Basis(Vector3.UP, angle).scaled(Vector3(s * 1.6, s * 0.38, s))
			pebbles.multimesh.set_instance_transform(i, Transform3D(basis, p))
			pebbles.multimesh.set_instance_color(i, Color("7b9190").lerp(Color("d3c7a0"), detail_rng.randf()))
		for i in range(72):
			var angle := detail_rng.randf_range(0, TAU)
			var radius := detail_rng.randf_range(15, 65)
			var p := center + Vector3(cos(angle) * radius, 0, sin(angle) * radius)
			var height := detail_rng.randf_range(0.25, 1.1)
			p.y = floor_height(p.x, p.z) + height * 0.5
			var basis := Basis(Vector3.FORWARD, detail_rng.randf_range(-0.24, 0.24)).scaled(Vector3(1, height, 1))
			tubes.multimesh.set_instance_transform(i, Transform3D(basis, p))
			tubes.multimesh.set_instance_color(i, Color("a0bcbc").lerp(Color("4a9b8c"), detail_rng.randf()))

func _detail_batch(label: String, mesh: Mesh, material: StandardMaterial3D, count: int) -> MultiMeshInstance3D:
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.use_colors = true
	multi.mesh = mesh
	multi.instance_count = count
	var node := MultiMeshInstance3D.new()
	node.name = label
	node.multimesh = multi
	var shared := material.duplicate() as StandardMaterial3D
	shared.vertex_color_use_as_albedo = true
	node.material_override = shared
	if shared.normal_texture != null:
		detail_materials.append(shared)
	add_child(node)
	detail_groups.append(node)
	return node

func _build_structure_details() -> void:
	# All new fittings are visual only: existing docking/sampling collision stays clear.
	for side in [-1.0, 1.0]:
		for z in [-8.0, 0.0, 8.0, 16.0]:
			box(home_root, Vector3(side * 15.0, -3.6, z), Vector3(0.18, 2.2, 0.18), dark_metal_material)
		box(home_root, Vector3(side * 15.0, -2.4, 4), Vector3(0.16, 0.16, 25), dark_metal_material)
		for z in [4.0, 10.0, 16.0]:
			box(home_root, Vector3(side * 10.9, 5.0, z), Vector3(7.4, 0.14, 0.16), dark_metal_material)
		var pipe := cylinder(home_root, Vector3(side * 12.3, -3.3, 10), 0.28, 13, dark_metal_material, 10)
		pipe.rotation.x = PI / 2
		for z in [3.8, 10.0, 16.2]:
			var clamp_ring := torus(home_root, Vector3(side * 12.3, -3.3, z), 0.32, 0.07, metal_material)
			clamp_ring.rotation.x = PI / 2
	for x in range(9):
		box(home_root, Vector3(-12.0 + x * 3, -4.94, -5), Vector3(0.045, 0.045, 20), dark_metal_material)
		var stripe := box(home_root, Vector3(-12.0 + x * 3, -4.87, -12.8), Vector3(0.85, 0.035, 1.3), amber_material)
		stripe.rotation.y = -0.4
	# Repeated pressure-vessel bolts are one batch instead of hundreds of nodes.
	var bolt_mesh := SphereMesh.new()
	bolt_mesh.radius = 0.12
	bolt_mesh.height = 0.14
	bolt_mesh.radial_segments = 6
	bolt_mesh.rings = 3
	var bolt_positions: Array[Vector3] = []
	for side in [-1.0, 1.0]:
		for z in range(12):
			bolt_positions.append(DeepEchoMission.HOME + Vector3(side * 15.8, -4.92, -12 + z * 2.5))
	for i in range(site_roots.size()):
		var root := site_roots[i]
		var platform := cylinder(root, Vector3(0, -10.4, 0), 3.0, 0.5, dark_metal_material, 12)
		platform.name = "SamplerPlinth"
		for level in [-9.5, -7.5, -5.5]:
			var collar := torus(root, Vector3(0, level, 0), 0.64, 0.09, metal_material)
			collar.name = "SamplerCollar"
		for side in [-1.0, 1.0]:
			box(root, Vector3(side * 0.85, -6.6, 0), Vector3(0.26, 2.6, 0.65), hull_material)
			box(root, Vector3(side * 0.85, -5.8, -0.34), Vector3(0.16, 0.12, 0.04), cyan_material)
		for j in range(8):
			var a := float(j) * TAU / 8
			bolt_positions.append(root.position + Vector3(cos(a) * 2.5, -10.1, sin(a) * 2.5))
		if i == 1:
			# Ground-based pipework and a broken service frame beside the old relay.
			for j in range(3):
				var pipe := cylinder(root, Vector3(16, -8.5 + j * 1.2, -2.7), 0.24, 22, dark_metal_material, 10)
				pipe.rotation.z = PI / 2
			for j in range(5):
				box(root, Vector3(5 + j * 4.3, -2.5, -17.1), Vector3(0.13, 6.5, 0.11), dark_metal_material)
	var bolts := _detail_batch("PressureFasteners", bolt_mesh, dark_metal_material, bolt_positions.size())
	for i in range(bolt_positions.size()):
		bolts.multimesh.set_instance_transform(i, Transform3D(Basis.IDENTITY, bolt_positions[i]))
		bolts.multimesh.set_instance_color(i, Color("b4c7c2"))

func set_low_quality(enabled: bool) -> void:
	low_quality = enabled
	for material in detail_materials:
		material.normal_enabled = not enabled
	for group in detail_groups:
		group.multimesh.visible_instance_count = group.multimesh.instance_count / 2 if enabled else -1
	for group in fish_groups:
		group.multimesh.visible_instance_count = 12 if enabled else -1
	if is_instance_valid(spores_node):
		spores_node.multimesh.visible_instance_count = 350 if enabled else -1

func _build_boundaries() -> void:
	# Four outer walls, surface and absolute pressure floor stop leaving the world.
	for data in [
		[Vector3(0, 3, -350), Vector3(1600, 6, 1700)],
		[Vector3(0, -215, -350), Vector3(1600, 6, 1700)],
		[Vector3(-775, -100, -350), Vector3(6, 250, 1700)],
		[Vector3(775, -100, -350), Vector3(6, 250, 1700)],
		[Vector3(0, -100, 423), Vector3(1600, 250, 6)],
		[Vector3(0, -100, -1110), Vector3(1600, 250, 6)]]:
		var body := StaticBody3D.new()
		body.position = data[0]
		var shape := CollisionShape3D.new()
		var s := BoxShape3D.new()
		s.size = data[1]
		shape.shape = s
		body.add_child(shape)
		add_child(body)

func create_submarine(parent: Node3D) -> Node3D:
	sub_root = Node3D.new()
	parent.add_child(sub_root)
	var hull_mat := hull_material
	var dark_mat := dark_metal_material
	var capsule := CapsuleMesh.new()
	capsule.radius = 0.9
	capsule.height = 4.4
	capsule.radial_segments = 20
	capsule.rings = 6
	var hull := mesh_at(sub_root, capsule, hull_mat, Vector3.ZERO)
	hull.rotation.x = PI / 2
	var window := orb(sub_root, Vector3(0, 0.15, -1.85), 0.72, mat(Color("133c50"), 0.3, 0.55))
	window.scale = Vector3(1, 0.8, 0.5)
	var window_rim := torus(sub_root, Vector3(0, 0.15, -1.9), 0.69, 0.055, dark_mat)
	window_rim.rotation.x = PI / 2
	window_rim.scale.y = 0.8
	for z in [-1.0, 0.45, 1.25]:
		var seam := torus(sub_root, Vector3(0, 0, z), 0.895, 0.018, dark_mat)
		seam.rotation.x = PI / 2
	for side in [-1.0, 1.0]:
		box(sub_root, Vector3(side * 0.75, 0.46, 0.1), Vector3(0.06, 0.12, 2.1), dark_mat)
		for z in [-0.85, -0.25, 0.35, 0.95]:
			var bolt := orb(sub_root, Vector3(side * 0.89, 0.12, z), 0.045, metal_material)
			bolt.scale = Vector3(0.45, 1, 1)
		for z in [-0.7, 0.0, 0.7]:
			box(sub_root, Vector3(side * 0.46, 0.76, z), Vector3(0.15, 0.025, 0.32), dark_mat)
		var tank := cylinder(sub_root, Vector3(side * 1.1, -0.48, 0.25), 0.32, 3.2, dark_mat)
		tank.rotation.x = PI / 2
		box(sub_root, Vector3(side * 1.0, -1, 0.2), Vector3(0.16, 0.16, 3.6), metal_material)
		box(sub_root, Vector3(side * 1.1, 0.0, -1.0), Vector3(0.4, 0.3, 0.7), metal_material)
		orb(sub_root, Vector3(side * 1.1, 0.0, -1.4), 0.16, light_material)
		var thruster := cylinder(sub_root, Vector3(side * 1.15, 0, 1.25), 0.35, 0.9, metal_material)
		thruster.rotation.x = PI / 2
		var prop := torus(sub_root, Vector3(side * 1.15, 0, 1.7), 0.27, 0.06, cyan_material)
		prop.rotation.x = PI / 2
	box(sub_root, Vector3(0, 0.96, 0.4), Vector3(0.18, 1, 1.0), metal_material)
	orb(sub_root, Vector3(0, 1.5, 0.4), 0.12, amber_material)
	nose_light = SpotLight3D.new()
	nose_light.position = Vector3(0, 0.25, -2.0)
	nose_light.light_color = Color("bbdfdd")
	nose_light.light_energy = 5.0
	nose_light.spot_range = 70
	nose_light.spot_angle = 40
	nose_light.spot_attenuation = 0.6
	nose_light.shadow_enabled = false
	parent.add_child(nose_light)
	return sub_root

func spawn_ping(pos: Vector3) -> void:
	var material := mat(Color(0.16, 0.95, 0.8, 0.56), 2)
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var ring := torus(self, pos, 1, 0.035, material)
	rings.append(ring)
	pulse_age.append(0.0)

func _process(dt: float) -> void:
	time += dt
	for g in range(fish_groups.size()):
		var multi := fish_groups[g].multimesh
		var t := time * 0.12 + fish_phase[g]
		var center := fish_origins[g] + Vector3(sin(t) * 25, sin(t * 0.7) * 5, cos(t) * 20)
		var visible_count := multi.visible_instance_count if multi.visible_instance_count >= 0 else multi.instance_count
		for i in range(visible_count):
			var f := float(i)
			var pos := center + Vector3(sin(f * 2.4) * 12, sin(f * 1.4 + t) * 4, cos(f * 3.1) * 9)
			var direction := Vector3(cos(t), 0.05 * sin(t + f), -sin(t))
			var basis := Basis.looking_at(direction, Vector3.UP).scaled(Vector3(1, 1, 1 + sin(time * 6 + f) * 0.08))
			multi.set_instance_transform(i, Transform3D(basis, pos))
	for i in range(rings.size() - 1, -1, -1):
		pulse_age[i] += dt
		var age := pulse_age[i]
		if age > 4:
			rings[i].queue_free()
			rings.remove_at(i)
			pulse_age.remove_at(i)
		else:
			rings[i].scale = Vector3.ONE * (1 + age * 76)
			var material := rings[i].material_override as StandardMaterial3D
			material.albedo_color.a = (1 - age / 4.0) * 0.5
	for i in range(site_roots.size()):
		var root := site_roots[i]
		root.rotation.y = sin(time * 0.07 + i) * 0.01
