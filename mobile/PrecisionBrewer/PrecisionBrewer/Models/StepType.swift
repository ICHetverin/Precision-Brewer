//
//  StepType.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

enum StepType {
    case pour(_ targetMass: Double)
    case wait(_ durationSeconds: Int)
    case manual
}
