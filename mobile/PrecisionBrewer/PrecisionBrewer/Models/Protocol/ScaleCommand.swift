//
//  ScaleCommand.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

struct ScaleCommand : Encodable {
    let version: Int
    let type: ScaleCommandType
    let requestId: String
}
