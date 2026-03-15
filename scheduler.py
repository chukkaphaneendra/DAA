from typing import List, Dict, Any


def absval(x: int) -> int:
    return -x if x < 0 else x


def manhattan_distance(x: int, y: int) -> int:
    return absval(x) + absval(y)


def build_path(start_x: int, start_y: int, path_type: int) -> List[Dict[str, int]]:
    x, y = start_x, start_y
    path = [{"x": x, "y": y}]

    if path_type == 0:
        while x != 0:
            x += -1 if x > 0 else 1
            path.append({"x": x, "y": y})
        while y != 0:
            y += -1 if y > 0 else 1
            path.append({"x": x, "y": y})
    else:
        while y != 0:
            y += -1 if y > 0 else 1
            path.append({"x": x, "y": y})
        while x != 0:
            x += -1 if x > 0 else 1
            path.append({"x": x, "y": y})

    return path


def get_position(plan: Dict[str, Any], time_t: int):
    launch = plan["launch_time"]
    path = plan["path"]

    if time_t < launch:
        return None

    local_t = time_t - launch

    if 0 <= local_t < len(path):
        return path[local_t]

    return None


def get_edge(plan: Dict[str, Any], time_t: int):
    launch = plan["launch_time"]
    path = plan["path"]

    if time_t < launch:
        return None

    local_t = time_t - launch
    if 0 <= local_t < len(path) - 1:
        return path[local_t], path[local_t + 1]

    return None


def same_point(a: Dict[str, int], b: Dict[str, int]) -> bool:
    return a["x"] == b["x"] and a["y"] == b["y"]


def has_conflict(candidate: Dict[str, Any], accepted_plans: List[Dict[str, Any]]) -> bool:
    max_time = candidate["completion_time"]
    for plan in accepted_plans:
        max_time = max(max_time, plan["completion_time"])

    for t in range(0, max_time + 1):
        cand_pos = get_position(candidate, t)

        for plan in accepted_plans:
            other_pos = get_position(plan, t)

            if cand_pos is not None and other_pos is not None:
                if same_point(cand_pos, other_pos):
                    return True

        cand_edge = get_edge(candidate, t)

        for plan in accepted_plans:
            other_edge = get_edge(plan, t)

            if cand_edge is not None and other_edge is not None:
                a1, b1 = cand_edge
                a2, b2 = other_edge
                if same_point(a1, b2) and same_point(b1, a2):
                    return True

    return False


def finalize_result(accepted_plans: List[Dict[str, Any]], strategy_used: str) -> Dict[str, Any]:
    accepted_plans.sort(key=lambda r: r["robot_index"])
    makespan = max(plan["completion_time"] for plan in accepted_plans) if accepted_plans else 0

    return {
        "strategy_used": strategy_used,
        "total_robots": len(accepted_plans),
        "makespan": makespan,
        "robots": accepted_plans
    }


def schedule_canonical(robot_inputs: List[Dict[str, int]]) -> Dict[str, Any]:
    indexed = []
    for i, robot in enumerate(robot_inputs, start=1):
        indexed.append({
            "robot_index": i,
            "x": robot["x"],
            "y": robot["y"],
            "distance": manhattan_distance(robot["x"], robot["y"])
        })

    indexed.sort(key=lambda r: (r["distance"], r["robot_index"]))
    accepted_plans = []

    for robot in indexed:
        found = None

        for path_type in [0, 1]:
            path = build_path(robot["x"], robot["y"], path_type)

            for launch_time in range(0, 1000):
                arrival_time = launch_time + len(path) - 1
                completion_time = arrival_time + 1

                candidate = {
                    "robot_index": robot["robot_index"],
                    "start_x": robot["x"],
                    "start_y": robot["y"],
                    "launch_time": launch_time,
                    "arrival_time": arrival_time,
                    "completion_time": completion_time,
                    "path_length": len(path) - 1,
                    "path": path
                }

                if not has_conflict(candidate, accepted_plans):
                    found = candidate
                    break

            if found is not None:
                break

        if found is None:
            raise ValueError(f"No feasible plan found for robot {robot['robot_index']}")

        accepted_plans.append(found)

    return finalize_result(accepted_plans, "canonical")


def schedule_arrival_ordered(robot_inputs: List[Dict[str, int]]) -> Dict[str, Any]:
    indexed = []
    for i, robot in enumerate(robot_inputs, start=1):
        distance = manhattan_distance(robot["x"], robot["y"])
        indexed.append({
            "robot_index": i,
            "x": robot["x"],
            "y": robot["y"],
            "distance": distance
        })

    indexed.sort(key=lambda r: (r["distance"], r["robot_index"]))
    accepted_plans = []
    reserved_arrivals = set()

    for robot in indexed:
        found = None

        for arrival_time in range(robot["distance"], 1000):
            if arrival_time in reserved_arrivals:
                continue

            for path_type in [0, 1]:
                path = build_path(robot["x"], robot["y"], path_type)
                launch_time = arrival_time - (len(path) - 1)

                if launch_time < 0:
                    continue

                completion_time = arrival_time + 1

                candidate = {
                    "robot_index": robot["robot_index"],
                    "start_x": robot["x"],
                    "start_y": robot["y"],
                    "launch_time": launch_time,
                    "arrival_time": arrival_time,
                    "completion_time": completion_time,
                    "path_length": len(path) - 1,
                    "path": path
                }

                if not has_conflict(candidate, accepted_plans):
                    found = candidate
                    reserved_arrivals.add(arrival_time)
                    break

            if found is not None:
                break

        if found is None:
            raise ValueError(f"No feasible arrival-ordered plan found for robot {robot['robot_index']}")

        accepted_plans.append(found)

    return finalize_result(accepted_plans, "arrival")


def schedule_robots(robot_inputs: List[Dict[str, int]], strategy: str = "best") -> Dict[str, Any]:
    if strategy == "canonical":
        return schedule_canonical(robot_inputs)

    if strategy == "arrival":
        return schedule_arrival_ordered(robot_inputs)

    if strategy == "best":
        result_a = schedule_canonical(robot_inputs)
        result_b = schedule_arrival_ordered(robot_inputs)

        if result_a["makespan"] <= result_b["makespan"]:
            return result_a
        return result_b

    raise ValueError(f"Unknown strategy: {strategy}")