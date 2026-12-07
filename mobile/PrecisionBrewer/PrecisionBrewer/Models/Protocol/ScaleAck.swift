//
//  ScaleAck.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

struct ScaleAck: Decodable {
    let version: Int
    let type: String
    let requestId: String?
    let ok: Bool
    let error: ScaleError?
}
