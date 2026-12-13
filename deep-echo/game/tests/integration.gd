extends SceneTree

# Explicit scene/API integration driver. This is not a real UI input test.
var failures := 0
var checks := 0
var game: Node

func _initialize() -> void:
	call_deferred("run")

func check(label: String, condition: bool) -> void:
	checks += 1
	print(("PASS " if condition else "FAIL ") + label)
	if not condition:
		failures += 1

func frames(count: int) -> void:
	for i in range(count):
		await physics_frame

func run() -> void:
	change_scene_to_file("res://main.tscn")
	await process_frame
	await process_frame
	game = current_scene
	game.save_path = "res://.integration_save.json"
	game.settings_path = "res://.integration_settings.json"
	root.size = Vector2i(390, 844)
	await process_frame
	await process_frame
	check("390px menu fits viewport", game.hud.menu_panel.position.x >= 0 and game.hud.menu_panel.position.x + game.hud.menu_panel.size.x <= 390.5)
	check("scene builds terrain, home and three sites", game.ocean.site_roots.size() == 3 and game.ship != null and game.hud.current_page == "briefing")
	game._on_action("start")
	await frames(3)
	check("start action enters playable state", game.page == "play" and game.mission.active)
	var touch_rect: Rect2 = game.hud.sample_button.get_global_rect()
	check("390px touch sample button is on screen", touch_rect.position.x >= 0 and touch_rect.end.x <= 390 and touch_rect.end.y <= 844)
	var driving_buttons: Array = []
	for button in game.hud.hold_buttons:
		driving_buttons.append(button)
	driving_buttons.append(game.hud.sonar_button)
	driving_buttons.append(game.hud.return_button)
	for button in game.hud.top_buttons.get_children():
		driving_buttons.append(button)
	var all_sized := driving_buttons.size() == 14
	var all_inside := true
	var none_overlap := true
	for i in range(driving_buttons.size()):
		var rect: Rect2 = driving_buttons[i].get_global_rect()
		all_sized = all_sized and rect.size.x >= 44 and rect.size.y >= 44
		all_inside = all_inside and Rect2(0, 0, 390, 844).encloses(rect)
		for j in range(i):
			none_overlap = none_overlap and not rect.intersects(driving_buttons[j].get_global_rect())
	check("390px all 14 driving buttons are at least 44px", all_sized)
	check("390px all driving buttons fit viewport without overlap", all_inside and none_overlap)
	var telemetry := Rect2(18, 844 - 312, 320, 78)
	var telemetry_clear := true
	for button in driving_buttons:
		telemetry_clear = telemetry_clear and not telemetry.intersects(button.get_global_rect())
	check("390px telemetry remains clear of driving buttons", telemetry_clear)
	var before: Vector3 = game.ship.position
	game._on_touch("forward", true)
	await frames(90)
	game._on_touch("forward", false)
	check("touch API drives CharacterBody3D", game.ship.position.distance_to(before) > 3)
	game._on_action("pause")
	var frozen: float = game.mission.elapsed
	await frames(20)
	check("pause freezes mission resources", game.page == "pause" and is_equal_approx(game.mission.elapsed, frozen))
	game._on_action("settings")
	check("settings page", game.hud.current_page == "settings")
	game._on_action("back")
	game._on_action("resume")
	game._on_action("camera")
	check("cockpit camera toggles visible submarine", game.cockpit and not game.ship_visual.visible)
	game._on_action("camera")
	for i in range(3):
		game.ship.position = DeepEchoMission.SITE_POSITIONS[i] + Vector3(0, 0, 6)
		game.ship.velocity = Vector3.ZERO
		await frames(3)
		game.mission.sonar_cooldown = 0
		game._on_action("sonar")
		check("scene sonar discovers site " + str(i + 1), game.mission.discovered[i])
		game._on_touch("sample", true)
		await frames(1340)
		game._on_touch("sample", false)
		check("scene sampling and auto-save " + str(i + 1), game.mission.sampled[i] and FileAccess.file_exists(game.save_path))
	game._on_action("pause")
	game._on_action("save")
	var saved_position: Vector3 = game.ship.position
	game.ship.position = DeepEchoMission.HOME
	game._on_action("continue")
	check("file save restores progress and position", game.mission.completed_count() == 3 and game.ship.position.distance_to(saved_position) < 1)
	game._on_action("logbook")
	check("logbook has return action", game.hud.current_page == "logbook" and game.hud.menu_body.get_child_count() > 5)
	game._on_action("back")
	game._on_action("return")
	await frames(200 * 60)
	check("full C-to-home return assist physical route", game.ship.position.distance_to(DeepEchoMission.HOME) < 19 and game.mission.hull > 0 and game.mission.active)
	game.ship.velocity = Vector3.ZERO
	await frames(3)
	game._on_touch("sample", true)
	await frames(4)
	game._on_touch("sample", false)
	check("dock action produces success report", game.page == "ending" and game.mission.outcome == "success")
	game._on_action("start")
	game.mission.oxygen = 0
	await frames(4)
	check("empty oxygen produces failure report", game.page == "ending" and game.mission.outcome == "failed")
	game._on_action("start")
	await frames(3)
	check("retry starts fresh playable mission", game.mission.active and game.mission.oxygen > 99 and game.mission.completed_count() == 0)
	print("DEEP ECHO SCENE/API INTEGRATION: %s (%d/%d)" % ["PASS" if failures == 0 else "FAIL", checks - failures, checks])
	game.queue_free()
	await process_frame
	# The real audio thread needs one buffer period to release generator playback.
	OS.delay_msec(150)
	await process_frame
	quit(0 if failures == 0 else 1)
