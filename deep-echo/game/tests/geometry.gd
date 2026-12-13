extends SceneTree

# Geometry/material regression on the real generated mesh, independent of UI play.
var failures := 0
var checks := 0

func _initialize() -> void:
	call_deferred("run")

func check(label: String, condition: bool) -> void:
	checks += 1
	print(("PASS " if condition else "FAIL ") + label)
	if not condition:
		failures += 1

func bodies(node: Node, found: Array[CollisionObject3D]) -> void:
	if node is CollisionObject3D:
		found.append(node)
	for child in node.get_children():
		bodies(child, found)

func run() -> void:
	var world := DeepEchoWorld.new()
	root.add_child(world)
	await process_frame
	await physics_frame
	var mesh := world.terrain_node.mesh as ArrayMesh
	var arrays := mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var tangents: PackedFloat32Array = arrays[Mesh.ARRAY_TANGENT]
	var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV]
	check("mesh preserves 14,641 vertices and 28,800 terrain triangles", vertices.size() == 14641 and indices.size() == 86400)
	var clockwise := true
	var aligned := true
	var finite_normals := normals.size() == vertices.size()
	var minimum_y := 1.0
	for i in range(0, indices.size(), 3):
		var a := indices[i]
		var b := indices[i + 1]
		var c := indices[i + 2]
		var face := (vertices[c] - vertices[a]).cross(vertices[b] - vertices[a]).normalized()
		clockwise = clockwise and face.y > 0.2
		minimum_y = minf(minimum_y, face.y)
		aligned = aligned and face.dot(normals[a]) > 0.65 and face.dot(normals[b]) > 0.65 and face.dot(normals[c]) > 0.65
	for normal in normals:
		finite_normals = finite_normals and normal.is_finite() and absf(normal.length() - 1) < 0.002 and normal.y > 0.2
	check("every Godot clockwise terrain face points to +Y (min Y %.4f)" % minimum_y, clockwise)
	check("all smooth normals are finite unit upward normals", finite_normals)
	check("face winding and vertex normals agree on every triangle", aligned)
	var tangent_valid := tangents.size() == vertices.size() * 4
	for i in range(0, tangents.size(), 4):
		var tangent := Vector3(tangents[i], tangents[i + 1], tangents[i + 2])
		tangent_valid = tangent_valid and tangent.is_finite() and tangent.length() > 0.99 and absf(tangent.dot(normals[i / 4])) < 0.002
	check("sand UVs and finite orthogonal tangent frames cover the mesh", uv.size() == vertices.size() and tangent_valid)
	var material := world.terrain_material
	check("terrain material is explicitly opaque and alpha=1", material.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED and is_equal_approx(material.albedo_color.a, 1.0))
	check("terrain keeps single-sided back-face culling", material.cull_mode == BaseMaterial3D.CULL_BACK)
	check("terrain has shared mipmapped sand and normal textures", material.albedo_texture is NoiseTexture2D and material.normal_texture is NoiseTexture2D and material.normal_enabled and material.albedo_texture.generate_mipmaps)
	var terrain_body := world.terrain_node.get_node("SeabedCollision") as StaticBody3D
	var shape := terrain_body.get_child(0).shape as ConcavePolygonShape3D
	check("collision is also single-sided", not shape.backface_collision)
	var found: Array[CollisionObject3D] = []
	bodies(world, found)
	check("decorative detail adds no collision obstacles (133 established bodies)", found.size() == 133)
	var excluded: Array[RID] = []
	for body in found:
		if body != terrain_body:
			excluded.append(body.get_rid())
	var top_hits := 0
	var below_hits := 0
	var probes := 0
	var correct_normals := true
	for i in range(0, indices.size(), 1200):
		var p := (vertices[indices[i]] + vertices[indices[i + 1]] + vertices[indices[i + 2]]) / 3
		var query := PhysicsRayQueryParameters3D.create(p + Vector3.UP * 20, p - Vector3.UP * 20)
		query.exclude = excluded
		query.hit_back_faces = false
		var hit := world.get_world_3d().direct_space_state.intersect_ray(query)
		probes += 1
		if not hit.is_empty():
			top_hits += 1
			correct_normals = correct_normals and hit.collider == terrain_body and hit.normal.y > 0.2 and hit.position.distance_to(p) < 0.08
		query.from = p - Vector3.UP * 20
		query.to = p + Vector3.UP * 20
		if not world.get_world_3d().direct_space_state.intersect_ray(query).is_empty():
			below_hits += 1
	check("all %d front-face-only rays from water hit the true seabed" % probes, top_hits == probes and correct_normals)
	check("all underside rays reject the back face", below_hits == 0)
	world.set_low_quality(true)
	var light_details := true
	for group in world.detail_groups:
		light_details = light_details and group.multimesh.visible_instance_count == group.multimesh.instance_count / 2
	check("light quality drops normal maps and halves decorative instances", not world.terrain_material.normal_enabled and light_details and world.spores_node.multimesh.visible_instance_count == 350)
	world.set_low_quality(false)
	check("standard quality restores normal detail and opaque single side", world.terrain_material.normal_enabled and world.terrain_material.cull_mode == BaseMaterial3D.CULL_BACK and world.terrain_material.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED)
	print("DEEP ECHO GEOMETRY: %s (%d/%d)" % ["PASS" if failures == 0 else "FAIL", checks - failures, checks])
	world.queue_free()
	await process_frame
	quit(0 if failures == 0 else 1)
