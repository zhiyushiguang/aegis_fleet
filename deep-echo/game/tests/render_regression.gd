extends SceneTree

# Numeric GL Compatibility render regression, not an artistic screenshot review.
var failures := 0
var checks := 0
var output := ""

func _initialize() -> void:
	call_deferred("run")

func check(label: String, condition: bool) -> void:
	checks += 1
	print(("PASS " if condition else "FAIL ") + label)
	if not condition:
		failures += 1

func draw_frame() -> void:
	await process_frame
	await RenderingServer.frame_post_draw

func magenta_fraction(image: Image) -> float:
	var count := 0
	var total := 0
	for y in range(16, image.get_height() - 16):
		for x in range(16, image.get_width() - 16):
			var pixel := image.get_pixel(x, y)
			if pixel.r > 0.65 and pixel.b > 0.65 and pixel.g < 0.2:
				count += 1
			total += 1
	return float(count) / total

func difference(a: Image, b: Image) -> float:
	var maximum := 0.0
	for y in range(16, a.get_height() - 16):
		for x in range(16, a.get_width() - 16):
			var aa := a.get_pixel(x, y)
			var bb := b.get_pixel(x, y)
			maximum = maxf(maximum, maxf(absf(aa.r - bb.r), maxf(absf(aa.g - bb.g), absf(aa.b - bb.b))))
	return maximum

func run() -> void:
	output = ProjectSettings.globalize_path("res://../verification/seabed-music-20261212/render").simplify_path()
	DirAccess.make_dir_recursive_absolute(output)
	root.size = Vector2i(1440, 900)
	change_scene_to_file("res://main.tscn")
	for i in range(20):
		await process_frame
	var game := current_scene
	game.set_physics_process(false)
	game.ocean.set_process(false)
	game._show_page("play")
	game.hud.toast_time = 0
	var world: DeepEchoWorld = game.ocean
	# Isolated viewport uses the actual terrain mesh/material and an unshaded
	# magenta witness behind it. No double-side material substitution occurs.
	var viewport := SubViewport.new()
	viewport.size = Vector2i(256, 256)
	viewport.own_world_3d = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var isolated := Node3D.new()
	viewport.add_child(isolated)
	var env_node := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 1.0
	env_node.environment = env
	isolated.add_child(env_node)
	var terrain := MeshInstance3D.new()
	terrain.mesh = world.terrain_node.mesh
	terrain.material_override = world.terrain_material
	isolated.add_child(terrain)
	var witness := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(2100, 2100)
	witness.mesh = plane
	var witness_material := StandardMaterial3D.new()
	witness_material.albedo_color = Color(1, 0, 1)
	witness_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	witness_material.cull_mode = BaseMaterial3D.CULL_DISABLED
	witness.material_override = witness_material
	witness.position = Vector3(0, -230, -300)
	isolated.add_child(witness)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 30
	camera.far = 500
	isolated.add_child(camera)
	camera.current = true
	var p := Vector3(-165, world.floor_height(-165, -240), -240)
	camera.position = p + Vector3.UP * 45
	camera.look_at(p, Vector3.FORWARD)
	world.set_low_quality(false)
	await draw_frame()
	await draw_frame()
	var above := viewport.get_texture().get_image()
	above.save_png(output.path_join("seabed-standard-above.png"))
	check("clockwise terrain covers above-view witness on GL Compatibility", magenta_fraction(above) < 0.001)
	witness.visible = false
	await draw_frame()
	var without_witness := viewport.get_texture().get_image()
	var opacity_delta := difference(above, without_witness)
	print("OPAQUE PIXEL maximum witness delta=", opacity_delta)
	check("opaque seabed pixels do not change when background witness is removed", opacity_delta <= 1.0 / 255)
	terrain.visible = false
	witness.visible = true
	await draw_frame()
	var control := viewport.get_texture().get_image()
	control.save_png(output.path_join("witness-control.png"))
	check("witness is visible when terrain is hidden (positive render control)", magenta_fraction(control) > 0.99)
	terrain.visible = true
	world.set_low_quality(true)
	await draw_frame()
	var light := viewport.get_texture().get_image()
	light.save_png(output.path_join("seabed-light-above.png"))
	check("light quality preserves visible single-sided opaque top surface", magenta_fraction(light) < 0.001)
	camera.position = p - Vector3.UP * 35
	camera.look_at(p, Vector3.FORWARD)
	witness.position.y = p.y + 55
	await draw_frame()
	var below := viewport.get_texture().get_image()
	below.save_png(output.path_join("seabed-below-cull.png"))
	check("back-face culling exposes witness when viewed from underneath", magenta_fraction(below) > 0.99)
	viewport.queue_free()
	await process_frame
	world.set_low_quality(false)
	for i in range(4):
		var target: Vector3 = DeepEchoMission.HOME if i == 0 else DeepEchoMission.SITE_POSITIONS[i - 1]
		game.ship.position = target + Vector3(0, 4, 23)
		game.mission.position = game.ship.position
		game.yaw = 0
		game.pitch = -0.2
		game._update_camera(1)
		await draw_frame()
		var image := root.get_texture().get_image()
		var error := image.save_png(output.path_join("landmark-%d-standard.png" % i))
		check("actual landmark %d renders and saves 1440px fixture" % i, error == OK and image.get_width() == 1440)
	game.low_quality = true
	game._apply_quality()
	await draw_frame()
	root.get_texture().get_image().save_png(output.path_join("landmark-3-light.png"))
	print("GL RENDERER ", RenderingServer.get_video_adapter_name(), " / ", RenderingServer.get_current_rendering_method())
	print("DEEP ECHO NUMERIC RENDER: %s (%d/%d)" % ["PASS" if failures == 0 else "FAIL", checks - failures, checks])
	game.queue_free()
	await process_frame
	await create_timer(0.15).timeout
	quit(0 if failures == 0 else 1)
